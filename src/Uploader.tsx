import { useEffect, useMemo, useRef, useState } from "react";
import type { Address, Transaction } from "@solana/kit";
import { MAX_ACCOUNT_SIZE, getBufferAddress, randomSeed, sha256, toHex, type BufferPlanner, type BufferPlannerOptions, type TransactionPlan } from "@sdk";
import {
    land,
    REBROADCAST_MS,
    explorerUrl,
    getAccountBytes,
    bestVersion,
    sendRaw,
    signBatch,
    sleep,
    sol,
    type BatchSigner,
    type Cluster,
    type ErrorContext,
    type Rpc,
    type SignedBatch,
} from "./solana";

type Planner = BufferPlanner & { close(): TransactionPlan };
type CellState = "todo" | "sent" | "landed" | "failed";
type Phase = "empty" | "ready" | "signing" | "creating" | "writing" | "verifying" | "missing" | "done" | "closing" | "closed";

const MAX_CELLS = 144;
const MODES = ["text", "file"] as const;
/** Transactions per wallet approval. */
const BATCH = 150;
/** Transactions in flight at once (public RPCs rate-limit bursts). */
const IN_FLIGHT = 8;
/** Priority fee in micro-lamports per CU: on mainnet only, where blocks fill up. */
const priorityFor = (cluster: Cluster) => (cluster.id === "mainnet" ? 200_000n : undefined);

export interface UploaderProps {
    kind: ErrorContext & ("nanobuffer" | "sigmabuffer");
    cluster: Cluster;
    rpc: Rpc;
    signer: BatchSigner | null;
    programAddress: Address | null;
    /** Why uploading isn't possible yet, if it isn't. */
    blocked?: string;
    header: number;
    makePlanner: (data: Uint8Array, opts: BufferPlannerOptions) => Planner;
    /** Opens the wallet picker. */
    onConnect: () => void;
    /** A buffer was created, filled and checked (with its data), or closed (null). */
    onResult?: (result: { address: Address; data: Uint8Array } | null) => void;
}

export function Uploader({ kind, cluster, rpc, signer, programAddress, blocked, header, makePlanner, onConnect, onResult }: UploaderProps) {
    const [data, setData] = useState<Uint8Array | null>(null);
    const [name, setName] = useState("");
    const [mode, setMode] = useState<"text" | "file">("text");
    const [text, setText] = useState("gm");
    const [phase, setPhase] = useState<Phase>("empty");
    const [cells, setCells] = useState<CellState[]>([]);
    const [error, setError] = useState("");
    const [rent, setRent] = useState<bigint | null>(null);
    const priority = priorityFor(cluster);
    const [buffer, setBuffer] = useState<{ address: Address } | null>(null);
    const seedMemo = useRef("");
    const [missing, setMissing] = useState(0);
    const [hashes, setHashes] = useState<{ expected: string; actual: string } | null>(null);
    const [dragging, setDragging] = useState(false);
    const plannerRef = useRef<Planner | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const version = signer ? bestVersion(signer) : 1;
    const busy = phase === "signing" || phase === "creating" || phase === "writing" || phase === "verifying" || phase === "closing";

    // A planner with a placeholder buffer, just for counting transactions and sizing the strip.
    const preview = useMemo(() => {
        if (!data || !signer || !programAddress) return null;
        try {
            return makePlanner(data, { buffer: signer.address, seed: randomSeed(), authority: signer.address, version, microLamportsPerComputeUnit: priority });
        } catch {
            return null;
        }
    }, [data, signer, programAddress, priority, makePlanner, version]);

    const shardCount = preview?.shards.length ?? (data ? Math.max(1, Math.ceil(data.length / (version === 1 ? 3900 : 1000))) : 0);
    const tooBig = data ? data.length + header > MAX_ACCOUNT_SIZE : false;

    useEffect(() => {
        if (!data || busy || phase === "done" || phase === "closed") return;
        setCells(Array(shardCount).fill("todo"));
        setRent(null);
        rpc.getMinimumBalanceForRentExemption(BigInt(data.length + header)).send().then(setRent).catch(() => {});
    }, [data, shardCount, rpc, header]); // eslint-disable-line react-hooks/exhaustive-deps

    const [media, setMedia] = useState(false);
    const choose = (bytes: Uint8Array, label: string, type = "") => {
        setMedia(/^(image|video|audio)\//.test(type));
        setData(bytes);
        setName(label);
        setPhase("ready");
        setError("");
        setBuffer(null);
        plannerRef.current = null;
    };
    const clear = () => {
        setData(null);
        setPhase("empty");
        setMedia(false);
    };
    const onFile = async (file: File | undefined) => {
        if (file) choose(new Uint8Array(await file.arrayBuffer()), file.name, file.type);
    };

    // Text is live: what you type is what gets written.
    const editable = phase === "empty" || phase === "ready";
    useEffect(() => {
        if (!editable || mode === "file") return;
        const bytes = new TextEncoder().encode(text);
        if (bytes.length) choose(bytes, `${bytes.length}-byte message`);
        else clear();
    }, [mode, text, editable]); // eslint-disable-line react-hooks/exhaustive-deps

    const fees = preview ? BigInt(preview.shards.length + 1) * 5000n : 0n;
    const mark = (indices: number[], state: CellState) =>
        setCells((prev) => {
            const next = prev.slice();
            for (const i of indices) next[i] = state;
            return next;
        });

    /** Times the still-missing chunks get re-signed after their blockhash expires. */
    const RESIGN_ROUNDS = 3;

    /** Fire-and-forget broadcast, at most IN_FLIGHT requests at once. */
    async function broadcast(txs: Transaction[]) {
        let next = 0;
        await Promise.all(
            Array.from({ length: IN_FLIGHT }, async () => {
                while (next < txs.length) {
                    await sendRaw(rpc, txs[next++]!).catch(() => {}); // the account tells us what landed
                }
            }),
        );
    }

    /**
     * Pushes every chunk on chain without watching transaction status: sign
     * each chunk once, broadcast them all in parallel, then read the account,
     * find the chunks whose bytes still don't match, and rebroadcast only those.
     * Signed transactions are reused until their blockhash expires; only then
     * are the missing ones re-signed (one wallet approval per batch).
     */
    async function pushUntilComplete(planner: Planner, account: Address, presigned = new Map<number, Transaction>(), lastValid = 0n) {
        const signed = presigned;
        let validUntil = lastValid;
        let resigns = 0;
        for (;;) {
            const onChain = await getAccountBytes(rpc, account);
            if (!onChain) throw new Error("The buffer account isn't there any more. Start again.");
            const missing = planner.missingShards(onChain);
            const pending = new Set(missing);
            setMissing(missing.length);
            setCells(planner.shards.map((_, i) => (pending.has(i) ? (signed.has(i) ? "sent" : "todo") : "landed")));
            if (!missing.length) return;

            const height = await rpc.getBlockHeight({ commitment: "confirmed" }).send();
            if (signed.size && height > validUntil) {
                // Everything still signed is dead: re-sign what's missing.
                if (resigns++ >= RESIGN_ROUNDS) {
                    throw new Error(`${missing.length} chunk${missing.length === 1 ? "" : "s"} still didn't land after ${RESIGN_ROUNDS} retries. The network may be busy. Try again in a minute.`);
                }
                signed.clear();
            }
            const unsigned = missing.filter((i) => !signed.has(i));
            for (let at = 0; at < unsigned.length; at += BATCH) {
                const ids = unsigned.slice(at, at + BATCH);
                setPhase("signing");
                const batch = await signBatch(rpc, signer!, ids.map((i) => planner.shardWrite(i)), [], version);
                setPhase("writing");
                batch.transactions.forEach((tx, k) => signed.set(ids[k]!, tx));
                validUntil = batch.lastValidBlockHeight;
                mark(ids, "sent");
                void broadcast(batch.transactions); // don't wait: start the next batch
            }
            if (!unsigned.length) void broadcast(missing.map((i) => signed.get(i)!));
            await sleep(REBROADCAST_MS);
        }
    }

    async function verify(planner: Planner, account: Address) {
        setPhase("verifying");
        const onChain = await getAccountBytes(rpc, account);
        if (!onChain) throw new Error("The buffer account isn't there. Start again.");
        const result = await planner.verify(onChain);
        setHashes({ expected: toHex(result.expected), actual: toHex(result.actual) });
        if (!result.ok) {
            setMissing(planner.missingShards(onChain).length);
            setPhase("missing");
            throw new Error("The buffer doesn't match your data yet.");
        }
        setPhase("done");
        onResult?.({ address: account, data: data! });
    }

    async function upload() {
        if (!data || !signer || !programAddress) return;
        setError("");
        setHashes(null);
        try {
            // Buffers live at createWithSeed addresses. The seed is remembered per
            // wallet and data, so if an upload is interrupted (a reload, a closed
            // tab), adding the same data again carries on in the same buffer.
            const memo = `nanobuffer:seed:${cluster.id}:${programAddress}:${signer.address}:${toHex(await sha256(data))}`;
            seedMemo.current = memo;
            const opts = (seed: string, address: Address) => ({ buffer: address, seed, authority: signer.address, version, microLamportsPerComputeUnit: priority });
            const saved = recall(memo);
            if (saved) {
                const address = await getBufferAddress({ authority: signer.address, seed: saved, programAddress });
                const planner = makePlanner(data, opts(saved, address));
                const existing = await getAccountBytes(rpc, address);
                if (existing?.length === planner.size) {
                    setBuffer({ address });
                    plannerRef.current = planner;
                    setPhase("writing");
                    await pushUntilComplete(planner, address);
                    await verify(planner, address);
                    return;
                }
            }

            const seed = randomSeed();
            const address = await getBufferAddress({ authority: signer.address, seed, programAddress });
            setBuffer({ address });
            const planner = makePlanner(data, opts(seed, address));
            plannerRef.current = planner;
            setCells(Array(planner.shards.length).fill("todo"));

            // One approval covers the create transaction and the first writes.
            setPhase("signing");
            const lamports = await rpc.getMinimumBalanceForRentExemption(BigInt(planner.size)).send();
            const first = planner.shards.slice(1, BATCH).map((_, k) => k + 1);
            const batch = await signBatch(rpc, signer, [planner.createAccount(lamports), ...first.map((i) => planner.shardWrite(i))], [], version);
            const [create, ...writes] = batch.transactions;
            remember(memo, seed);

            // Create: rebroadcast until the account exists.
            setPhase("creating");
            mark([0], "sent");
            await land(rpc, create!, batch.lastValidBlockHeight, kind, async () => !!(await getAccountBytes(rpc, address)));

            setPhase("writing");
            const presigned = new Map(writes.map((tx, k) => [first[k]!, tx]));
            void broadcast(writes);
            await pushUntilComplete(planner, address, presigned, batch.lastValidBlockHeight);
            await verify(planner, address);
        } catch (e) {
            fail(e);
        }
    }

    async function resend() {
        const planner = plannerRef.current;
        if (!planner || !buffer) return;
        setError("");
        try {
            setPhase("writing");
            await pushUntilComplete(planner, buffer.address);
            await verify(planner, buffer.address);
        } catch (e) {
            fail(e);
        }
    }

    async function close() {
        const planner = plannerRef.current;
        if (!planner || !signer) return;
        setError("");
        try {
            setPhase("closing");
            const signed = await signBatch(rpc, signer, [planner.close()], [], version);
            const gone = async () => !(await getAccountBytes(rpc, buffer!.address));
            await land(rpc, signed.transactions[0]!, signed.lastValidBlockHeight, kind, gone);
            forget(seedMemo.current);
            setPhase("closed");
            onResult?.(null);
        } catch (e) {
            fail(e, "done");
        }
    }

    function fail(e: unknown, back?: Phase) {
        const message = (e as Error)?.message ?? String(e);
        setError(/reject|denied|cancel/i.test(message) ? "You declined in your wallet. Nothing more was sent." : message);
        setCells((prev) => prev.map((c) => (c === "sent" ? "failed" : c)));
        // Once the buffer exists, what landed stays: offer to resend the rest.
        setPhase(back ?? (plannerRef.current && buffer ? "missing" : "ready"));
    }


    const landed = cells.filter((c) => c === "landed").length;
    const display = groupCells(cells, MAX_CELLS);
    const canUpload = !!data && !!signer && !!programAddress && !blocked && !tooBig && phase === "ready";
    const started = phase !== "empty" && phase !== "ready";
    const reset = () => { setData(null); setPhase("empty"); setBuffer(null); setHashes(null); setError(""); };
    const approvals = Math.ceil(shardCount / BATCH);
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

    return (
        <ol className="steps" aria-label="Put data onchain">
            <li className={`step ${data ? "done" : ""}`}>
                <h3>Your data</h3>
                <div className="seg" role="tablist" aria-label="Kind of data" style={{ "--seg-index": MODES.indexOf(mode), "--seg-count": MODES.length } as React.CSSProperties}>
                    <span className="seg-thumb" aria-hidden="true" />
                    {MODES.map((m) => (
                        <button key={m} role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => { setMode(m); if (m === "file") clear(); }} disabled={started}>
                            {m === "file" ? "File" : "Text"}
                        </button>
                    ))}
                </div>
                {mode === "text" && (
                    <textarea
                        className="field"
                        aria-label="Text to store"
                        rows={3}
                        value={text}
                        placeholder="Type or paste anything"
                        onChange={(e) => setText(e.target.value)}
                        disabled={started}
                    />
                )}
                {mode === "file" && (
                    <button
                        type="button"
                        className={`drop ${dragging ? "drag" : ""}`}
                        onClick={() => fileInput.current?.click()}
                        disabled={started}
                        onDragOver={(e) => { e.preventDefault(); if (!started) setDragging(true); }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => { e.preventDefault(); setDragging(false); if (!started) onFile(e.dataTransfer.files[0]); }}
                    >
                        {data ? <><b>{name}</b><span>{fmtBytes(data.length)}. Click to pick another.</span></> : <><b>Drop a file here</b><span>or click to choose one, up to 10 MB</span></>}
                    </button>
                )}
                <input ref={fileInput} type="file" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
                {data && mode !== "file" && <p className="hint small">{fmtBytes(data.length)}</p>}
                {media && !tooBig && (
                    <p className="nudge">
                        This looks like an image, video or audio file. Buffers are for data a program reads, and hold a deposit while they're open. For keeping media,
                        a storage network like Arweave or IPFS is cheaper.
                    </p>
                )}
                {tooBig && <p className="error">That's over the 10 MB limit for one account. Pick something smaller.</p>}
            </li>

            <li className={`step ${phase === "done" || phase === "closing" || phase === "closed" ? "done" : ""}`}>
                <h3>Put it onchain</h3>
                {data && !tooBig && !started && (
                    <p className="summary">
                        {plural(shardCount, "transaction")}, {plural(approvals, "wallet approval")}. You put down{" "}
                        <b>{rent === null ? "a deposit" : `${sol(rent)}`}</b>, and get it back when you close the buffer.
                        {fees > 0n && <> Fees are about {sol(fees)}.</>}
                        {signer && version !== 1 && <> Your wallet can't sign the newer, larger transactions, so this takes more of them.</>}
                    </p>
                )}
                {started && (
                    <div className="cells" role="img" aria-label={`${landed} of ${cells.length} chunks onchain`}>
                        {display.map((c, i) => <i key={i} className={`c-${c}`} />)}
                    </div>
                )}
                <div className="actions" aria-live="polite">
                    {!started && (
                        !signer ? (
                            <button type="button" className="btn btn-go" onClick={onConnect}>Connect wallet</button>
                        ) : (
                            <button type="button" className="btn btn-go" onClick={upload} disabled={!canUpload}>Put it onchain</button>
                        )
                    )}
                    {!started && !data && <p className="hint">Add some data above first.</p>}
                    {!started && signer && blocked && <p className="hint">{blocked}</p>}
                    {phase === "signing" && <p className="status">Approve in your wallet.</p>}
                    {phase === "creating" && <p className="status">Creating the buffer…</p>}
                    {phase === "writing" && <p className="status">{landed} of {cells.length} chunks onchain…</p>}
                    {phase === "verifying" && <p className="status">Checking every byte…</p>}
                    {phase === "missing" && (
                        <>
                            <p className="status">{plural(missing, "chunk")} didn't make it. Everything else is onchain.</p>
                            <button type="button" className="btn btn-go" onClick={resend}>Send the rest</button>
                        </>
                    )}
                    {(phase === "done" || phase === "closing") && (
                        <p className="status ok">All {fmtBytes(data!.length)} are onchain and match your data.</p>
                    )}
                    {phase === "closed" && <p className="status ok">Closed. Your deposit is back in your wallet.</p>}
                    {error && <p className="error" role="alert">{error}</p>}
                </div>
            </li>

            <li className="step">
                <h3>Use it in your program</h3>
                {(phase === "done" || phase === "closing") && buffer ? (
                    <div className="use">
                        <p>Pass this address to your program as an account.</p>
                        <div className="address">
                            <code>{buffer.address}</code>
                            <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(buffer.address)}>Copy</button>
                        </div>
                        <p className="hint small">
                            <a className="link" href={explorerUrl(cluster, "address", buffer.address)} target="_blank" rel="noreferrer">View in explorer</a>
                            {hashes && <> sha256 <code>{hashes.actual}</code></>}
                        </p>
                        <p>When your program is done with it, close it to get your deposit back. You can also close it later from Your buffers.</p>
                        <div className="row">
                            <button type="button" className="btn" onClick={close} disabled={phase === "closing"}>
                                {phase === "closing" ? "Closing…" : `Close and get ${rent ? sol(rent) : "your deposit"} back`}
                            </button>
                            <button type="button" className="link" onClick={reset} disabled={phase === "closing"}>Store something else</button>
                        </div>
                    </div>
                ) : phase === "closed" ? (
                    <div className="row"><button type="button" className="btn" onClick={reset}>Store something else</button></div>
                ) : (
                    <p className="hint">You'll get the buffer's address here, to pass to your program.</p>
                )}
            </li>
        </ol>
    );
}

function recall(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}
function remember(key: string, seed: string) {
    try {
        localStorage.setItem(key, seed);
    } catch {}
}
function forget(key: string) {
    try {
        localStorage.removeItem(key);
    } catch {}
}

function groupCells(cells: CellState[], max: number): CellState[] {
    if (cells.length <= max) return cells;
    const per = Math.ceil(cells.length / max);
    const rank: Record<CellState, number> = { failed: 0, todo: 1, sent: 2, landed: 3 };
    const out: CellState[] = [];
    for (let at = 0; at < cells.length; at += per) {
        out.push(cells.slice(at, at + per).reduce((a, b) => (rank[b] < rank[a] ? b : a)));
    }
    return out;
}

export function fmtBytes(n: number): string {
    if (n < 1024) return `${n} bytes`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

