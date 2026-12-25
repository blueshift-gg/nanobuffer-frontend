import { useEffect, useMemo, useRef, useState } from "react";
import type { Address, Transaction, TransactionSigner } from "@solana/kit";
import { NanoBuffer, type WritePlan } from "@sdk";
import { Card } from "./Card";
import { highlight } from "./Code";
import { SigmaBuffer } from "@sdk/sigma";
import {
    explorerUrl,
    getAccountBytes,
    bestVersion,
    sha256,
    sol,
    toHex,
    type BatchSigner,
    type Cluster,
    type ErrorContext,
    type Rpc,
} from "./solana";

type Planner = WritePlan & { address: Address };
/** Largest account the runtime allows. */
const MAX_ACCOUNT_SIZE = 10 * 1024 * 1024;
type CellState = "todo" | "sent" | "landed" | "failed";
type Phase = "empty" | "ready" | "signing" | "creating" | "writing" | "verifying" | "missing" | "done" | "closing" | "closed";

const MAX_CELLS = 144;
const MODES = ["text", "file"] as const;
/** Transactions per wallet approval. */
const BATCH = 150;
/** Transactions in flight at once (public RPCs rate-limit bursts). */
const IN_FLIGHT = 8;

export interface UploaderProps {
    kind: ErrorContext & ("nanobuffer" | "sigmabuffer");
    cluster: Cluster;
    rpc: Rpc;
    signer: BatchSigner | null;
    programAddress: Address | null;
    /** Why writing isn't possible yet, if it isn't. */
    blocked?: string;
    /** Opens the wallet picker. */
    onConnect: () => void;
    /** A buffer was created, filled and checked (with its data), or closed (null). */
    onResult?: (result: { address: Address; data: Uint8Array } | null) => void;
}

export function Uploader({ kind, cluster, rpc, signer, programAddress, blocked, onConnect, onResult }: UploaderProps) {
    const header = kind === "nanobuffer" ? 32 : 0;
    const [data, setData] = useState<Uint8Array | null>(null);
    const [name, setName] = useState("");
    const [mode, setMode] = useState<"text" | "file">("text");
    const [text, setText] = useState("gm");
    const [phase, setPhase] = useState<Phase>("empty");
    const [cells, setCells] = useState<CellState[]>([]);
    const [error, setError] = useState("");
    const [buffer, setBuffer] = useState<{ address: Address } | null>(null);
    const [missing, setMissing] = useState(0);
    const [hashes, setHashes] = useState<{ expected: string; actual: string } | null>(null);
    const [dragging, setDragging] = useState(false);
    const plannerRef = useRef<Planner | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const version = signer ? bestVersion(signer) : 1;
    const busy = phase === "signing" || phase === "creating" || phase === "writing" || phase === "verifying" || phase === "closing";

    // The plan for this data and wallet: its buffer address, deposit and transactions.
    const buffers = useMemo(() => {
        if (!programAddress) return null;
        const options = { rpc, version, concurrency: IN_FLIGHT };
        return kind === "nanobuffer" ? new NanoBuffer(options) : new SigmaBuffer(programAddress, options);
    }, [rpc, kind, programAddress, version]);
    const [preview, setPreview] = useState<Planner | null>(null);
    useEffect(() => {
        setPreview(null);
        if (!data || !buffers || !signer) return;
        let live = true;
        buffers.write(data).transactions([signer.address]).then((p) => live && setPreview(p as Planner), () => {});
        return () => { live = false; };
    }, [data, buffers, signer?.address]); // eslint-disable-line react-hooks/exhaustive-deps

    const shardCount = preview?.chunks ?? (data ? Math.max(1, Math.ceil(data.length / (version === 1 ? 3900 : 1000))) : 0);
    const tooBig = data ? data.length + header > MAX_ACCOUNT_SIZE : false;
    const rent = preview?.deposit ?? null;

    useEffect(() => {
        if (!data || busy || phase === "done" || phase === "closed") return;
        setCells(Array(shardCount).fill("todo"));
    }, [data, shardCount]); // eslint-disable-line react-hooks/exhaustive-deps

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

    // One signature each; the close that returns the deposit is one more.
    const fees = preview ? BigInt(preview.chunks + 1) * 5000n : 0n;
    /** The connected wallet as a Kit signer. The SDK hands it each batch in one call, so the wallet asks once per batch. */
    const wallet = useMemo(() => {
        if (!signer) return null;
        return {
            address: signer.address,
            modifyAndSignTransactions: async (txs: readonly Transaction[]) => {
                setPhase("signing");
                try {
                    return await signer.signAll([...txs]);
                } finally {
                    setPhase("writing");
                }
            },
        } as unknown as TransactionSigner;
    }, [signer]);

    /** Uploads, or carries on: the SDK reads the account and sends only what is missing. */
    async function upload() {
        if (!data || !wallet || !buffers || !preview) return;
        setError("");
        setHashes(null);
        try {
            setBuffer({ address: preview.address });
            plannerRef.current = preview;
            setCells(Array(preview.chunks).fill("todo"));
            setPhase("creating");
            // The buffer's seed comes from the data, so the same data carries on in the same buffer after a reload.
            await buffers
                .write(data, {
                    onProgress: ({ missing }) => {
                        const pending = new Set(missing);
                        setMissing(missing.length);
                        setCells(Array.from({ length: preview.chunks }, (_, i) => (pending.has(i) ? "sent" : "landed")));
                    },
                })
                .send([wallet]);
            setPhase("verifying");
            const onChain = await getAccountBytes(rpc, preview.address);
            if (!onChain) throw new Error("The buffer account isn't there. Start again.");
            setHashes({ expected: toHex(await sha256(data)), actual: toHex(await sha256(onChain.subarray(header))) });
            setPhase("done");
            onResult?.({ address: preview.address, data });
        } catch (e) {
            fail(e);
        }
    }
    const resend = upload;

    async function close() {
        const plan = plannerRef.current;
        if (!wallet || !plan || !buffers) return;
        setError("");
        try {
            setPhase("closing");
            await buffers.close(plan.address).send([wallet]);
            setPhase("closed");
            onResult?.(null);
        } catch (e) {
            fail(e, "done");
        }
    }

    function fail(e: unknown, back?: Phase) {
        // The SDK's error says where the deposit is; its cause says why.
        const message = ((e as Error)?.cause as Error)?.message ?? (e as Error)?.message ?? String(e);
        setError(/reject|denied|cancel/i.test(message) ? "You declined in your wallet. Nothing more was sent." : message);
        setCells((prev) => prev.map((c) => (c === "sent" ? "failed" : c)));
        // Once the buffer exists, what landed stays: offer to resend the rest.
        setPhase(back ?? (plannerRef.current && buffer ? "missing" : "ready"));
    }


    // Each transaction of the plan and the bytes it writes; a long plan shows its first three and its last.
    const sends = (preview?.transactions ?? []).map((m, i) => ({ n: i + 1, bytes: ([...m.instructions].reverse().find((ix) => ix.programAddress === programAddress)?.data?.length ?? 4) - 4 }));
    const shown = sends.length > 5 ? [...sends.slice(0, 3), null, sends.at(-1)!] : sends;
    const landed = cells.filter((c) => c === "landed").length;
    const display = groupCells(cells, MAX_CELLS);
    const canUpload = !!data && !!signer && !!programAddress && !blocked && !tooBig && phase === "ready";
    const started = phase !== "empty" && phase !== "ready";
    const reset = () => { setData(null); setPhase("empty"); setBuffer(null); setHashes(null); setError(""); };
    const approvals = Math.ceil(shardCount / BATCH);
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

    return (
        <>
            <Card title="Data" text="What your program will read: text or a file, up to 10 MB." badge={data ? fmtBytes(data.length) : "Empty"} state={tooBig ? "no" : data ? "ok" : undefined}>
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
            </Card>

            <Card title="Review" text="What will be sent and what it costs, before you sign." badge={!data || tooBig ? "Pending" : preview ? "Ready" : "Needs a wallet"} state={data && !tooBig && preview ? "ok" : undefined}>
                {!data || tooBig ? (
                    <p className="hint">Add some data first.</p>
                ) : !preview ? (
                    <p className="hint">
                        {fmtBytes(data.length)} in about {plural(shardCount, "transaction")}. Connect a wallet to see the buffer's address, each transaction and the exact cost.
                    </p>
                ) : (
                    <div className="review">
                        <div>
                            <h4>What gets sent</h4>
                            <p className="review-to">
                                {fmtBytes(data.length)} to <code title={preview.address}>{preview.address}</code> on {cluster.name}, in {plural(sends.length, "transaction")} and{" "}
                                {plural(approvals, "wallet approval")}.
                            </p>
                            <ol className="sends">
                                {shown.map((row, i) =>
                                    row ? (
                                        <li key={i}>
                                            <span>{row.n}</span>
                                            <span>{row.n === 1 ? "Create the buffer, write" : "Write"}</span>
                                            <b>{fmtBytes(row.bytes)}</b>
                                        </li>
                                    ) : (
                                        <li key={i} className="more">
                                            <span>…</span>
                                            <span>{sends.length - 4} more writes like these</span>
                                        </li>
                                    ),
                                )}
                            </ol>
                        </div>
                        <div>
                            <h4>What it costs</h4>
                            <dl className="receipt">
                                <dt>Deposit, held while the buffer is open</dt><dd>{sol(preview.deposit)}</dd>
                                <dt>Network fees</dt><dd>{sol(fees)}</dd>
                                <dt>Leaves your wallet now</dt><dd>{sol(preview.deposit + fees)}</dd>
                                <dt>Comes back when you close it</dt><dd>{sol(preview.deposit)}</dd>
                                <dt className="total">You pay</dt><dd className="total">{sol(fees)}</dd>
                            </dl>
                        </div>
                    </div>
                )}
                {data && signer && version !== 1 && <p className="hint">Your wallet can't sign the newer, larger transactions, so this takes more of them.</p>}
            </Card>

            <Card
                title={phase === "done" || phase === "closing" ? "Written" : phase === "closed" ? "Closed" : "Write"}
                text={phase === "done" || phase === "closing" ? "Your data is onchain. Pass the buffer to your program, then close it." : "Your wallet signs, the chunks land, and every byte is checked."}
                badge={phase === "done" || phase === "closing" || phase === "closed" ? "Success" : busy ? "Working" : phase === "missing" ? "Incomplete" : canUpload ? "Ready" : "Pending"}
                state={phase === "done" || phase === "closing" || phase === "closed" ? "ok" : busy ? "busy" : phase === "missing" ? "no" : undefined}
            >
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
                            <button type="button" className="btn btn-go" onClick={upload} disabled={!canUpload}>Write it onchain</button>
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
                        <pre className="use-code"><code>{highlight(kind === "nanobuffer" ? "let buffer = NanoBuffer::from_account_view(buffer)?;" : `let buffer = SigmaBuffer::from_account_view(buffer, &address!("${programAddress}"))?;`)}</code></pre>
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
                    null
                )}
            </Card>
        </>
    );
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

