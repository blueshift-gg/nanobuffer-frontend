import { useCallback, useEffect, useState } from "react";
import { address, getAddressDecoder, isAddress, type Address } from "@solana/kit";
import { NANOBUFFER_PROGRAM_ADDRESS, getCloseInstruction, getSigmaCloseInstruction, sha256, toHex } from "@sdk";
import { listBuffers, type BufferEntry } from "./accounts";
import { bestVersion, explorerUrl, getAccountBytes, land, signBatch, sol, withLimits, type BatchSigner, type Cluster, type Rpc } from "./solana";
import { fmtBytes } from "./Uploader";
import { short } from "./wallet";
import type { Variant } from "./Code";

/** Closes per transaction: small enough for a 1232-byte v0 transaction. */
const CLOSES_PER_TX = 8;

interface Props {
    variant: Variant;
    cluster: Cluster;
    rpc: Rpc;
    signer: BatchSigner | null;
    /** nanobuffer, or your sigmabuffer program (null until there is one). */
    program: Address | null;
    /** Bumped by the page whenever a buffer was created or closed. */
    refresh: number;
}

/** Every buffer you still have a deposit in, with a way to close them. Hidden until there is one. */
export function Buffers({ variant, cluster, rpc, signer, program, refresh }: Props) {
    const [list, setList] = useState<BufferEntry[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [listError, setListError] = useState("");
    const [closing, setClosing] = useState<Set<Address>>(new Set());
    const [error, setError] = useState("");
    const [tick, setTick] = useState(0);
    const nano = variant === "nano";

    useEffect(() => {
        setList(null);
        setListError("");
        if (!signer || !program) return;
        let live = true;
        setLoading(true);
        listBuffers(rpc, program, nano ? signer.address : undefined)
            .then((l) => live && setList(l))
            .catch((e) => live && setListError(/not.*(allowed|available|supported)|excluded|disabled|-32601|-32010/i.test(String(e?.message ?? e)) ? "This network's RPC doesn't allow listing accounts." : "Couldn't list your buffers right now."))
            .finally(() => live && setLoading(false));
        return () => { live = false; };
    }, [rpc, program, signer?.address, nano, refresh, tick]); // eslint-disable-line react-hooks/exhaustive-deps

    const closeIx = useCallback(
        (buffer: Address) =>
            nano
                ? getCloseInstruction({ buffer, authority: signer!.address })
                : getSigmaCloseInstruction({ buffer, authority: signer!.address, programAddress: program! }),
        [nano, signer, program],
    );

    async function close(targets: Address[]) {
        if (!signer || !targets.length) return;
        setError("");
        setClosing(new Set(targets));
        try {
            const groups: Address[][] = [];
            for (let i = 0; i < targets.length; i += CLOSES_PER_TX) groups.push(targets.slice(i, i + CLOSES_PER_TX));
            const version = bestVersion(signer);
            const space = new Map(list?.map((b) => [b.address, b.space]));
            const txs = groups.map((g) => withLimits(g.map(closeIx), version, 1_000 + 100 * g.length, g.reduce((n, a) => n + (space.get(a) ?? 10 * 1024 * 1024), 0)));
            const signed = await signBatch(rpc, signer, txs, [], version);
            await Promise.all(
                signed.transactions.map((tx, k) =>
                    land(rpc, tx, signed.lastValidBlockHeight, nano ? "nanobuffer" : "sigmabuffer", async () => {
                        const left = await Promise.all(groups[k]!.map((a) => getAccountBytes(rpc, a)));
                        return left.every((x) => !x);
                    }),
                ),
            );
        } catch (e) {
            const message = (e as Error)?.message ?? String(e);
            setError(/reject|denied|cancel/i.test(message) ? "You declined in your wallet. Nothing was closed." : message);
        } finally {
            setClosing(new Set());
            setTick((t) => t + 1);
        }
    }

    const total = list?.reduce((n, b) => n + b.lamports, 0n) ?? 0n;
    const busy = closing.size > 0;

    // Only worth showing once there is something to show: a connected wallet
    // with buffers still open (or one being looked at).
    if (!signer || !program || !list?.length) return null;

    return (
        <section className="panel buffers" aria-labelledby="buffers-title">
            <div className="buffers-head">
                <h3 id="buffers-title">Your buffers</h3>
                {list && list.length > 0 && <span className="hint">{list.length} open, holding {sol(total)}</span>}
            </div>

            {list && list.length === 0 ? (
                <p className="hint">None open. Every deposit is back in your wallet.</p>
            ) : list ? (
                <>
                    <ul className="buffer-list">
                        {list.map((b) => (
                            <li key={b.address}>
                                <a className="buffer-open" href={explorerUrl(cluster, "address", b.address)} target="_blank" rel="noreferrer">
                                    <code>{short(b.address)}</code>
                                    <span>{fmtBytes(Math.max(0, b.space - (nano ? 32 : 0)))}</span>
                                </a>
                                <span className="buffer-dep">{sol(b.lamports)}</span>
                                <button type="button" className="btn btn-small" onClick={() => close([b.address])} disabled={busy}>
                                    {closing.has(b.address) ? "Closing…" : "Close"}
                                </button>
                            </li>
                        ))}
                    </ul>
                    {list.length > 1 && (
                        <div className="row">
                            <button type="button" className="btn" onClick={() => close(list.map((b) => b.address))} disabled={busy}>
                                {busy && closing.size === list.length ? "Closing…" : `Close all and get ${sol(total)} back`}
                            </button>
                            <span className="hint small">One wallet approval.</span>
                        </div>
                    )}
                </>
            ) : null}
            {error && <p className="error" role="alert">{error}</p>}


        </section>
    );
}


