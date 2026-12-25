import { useCallback, useEffect, useState } from "react";
import { address, generateKeyPairSigner, isAddress, type Address, type TransactionSigner } from "@solana/kit";
import { getSigmaBufferDeployment, LOADER_PROGRAM_SIZE, LOADER_PROGRAMDATA_HEADER, SigmaBuffer, type BufferPlannerOptions } from "@sdk";
import { programStatus } from "./accounts";
import { explorerUrl, isExecutable, land, signBatch, sol, type BatchSigner, type Cluster, type Rpc } from "./solana";
import { Uploader, type UploaderProps } from "./Uploader";
import { short } from "./wallet";

const PROGRAM_SIZE = 456;
const key = (cluster: Cluster, authority: string) => `sigmabuffer:${cluster.id}:${authority}`;

function remembered(cluster: Cluster, authority: string): Address | null {
    try {
        const v = localStorage.getItem(key(cluster, authority));
        return v && isAddress(v) ? address(v) : null;
    } catch {
        return null;
    }
}

interface SigmaProps {
    cluster: Cluster;
    rpc: Rpc;
    signer: BatchSigner | null;
    onConnect: () => void;
    /** The program in use, for the buffer list and the code examples. */
    onProgram: (program: Address | null) => void;
    onResult?: UploaderProps["onResult"];
}

export function SigmaPanel({ cluster, rpc, signer, onConnect, onProgram, onResult }: SigmaProps) {
    const [program, setProgramState] = useState<Address | null>(null);
    const setProgram = useCallback((p: Address | null) => { setProgramState(p); onProgram(p); }, [onProgram]);

    const [checking, setChecking] = useState(false);
    const [immutable, setImmutable] = useState(false);
    const [deploying, setDeploying] = useState("");
    const [error, setError] = useState("");
    const [cost, setCost] = useState<bigint | null>(null);
    const [paste, setPaste] = useState("");
    const [pasting, setPasting] = useState(false);

    useEffect(() => {
        setProgram(null);
        setError("");
        if (!signer) return;
        let live = true;
        const saved = remembered(cluster, signer.address);
        setChecking(true);
        // This browser remembers the program it deployed.
        (async () => (saved && (await isExecutable(rpc, saved).catch(() => false)) ? saved : null))()
            .then((p) => { if (live && p) setProgram(p); })
            .finally(() => live && setChecking(false));
        return () => { live = false; };
    }, [cluster, rpc, signer]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        Promise.all([LOADER_PROGRAM_SIZE, LOADER_PROGRAMDATA_HEADER + PROGRAM_SIZE].map((s) => rpc.getMinimumBalanceForRentExemption(BigInt(s)).send()))
            .then(([a, b]) => setCost(a + b + 3n * 5_000n)) // one transaction, three signatures
            .catch(() => setCost(null));
    }, [rpc]);

    const keep = (p: Address) => {
        setProgram(p);
        try {
            localStorage.setItem(key(cluster, signer!.address), p);
        } catch {}
    };

    async function deploy() {
        if (!signer) return;
        setError("");
        try {
            setDeploying("Building your program…");
            const [prog, loaderBuffer] = await Promise.all([generateKeyPairSigner(), generateKeyPairSigner()]);
            const authority = { address: signer.address } as TransactionSigner;
            const rent = (space: number) => rpc.getMinimumBalanceForRentExemption(BigInt(space)).send();
            const d = await getSigmaBufferDeployment({ authority, program: prog, loaderBuffer, rent, immutable });
            setDeploying("Approve the deploy in your wallet.");
            // One transaction: nothing depends on an earlier one, so wallets can simulate it.
            const signed = await signBatch(rpc, signer, d.transactions, [prog, loaderBuffer]);
            setDeploying("Deploying it…");
            for (const tx of signed.transactions) await land(rpc, tx, signed.lastValidBlockHeight, "deploy");
            setDeploying("");
            keep(d.programAddress);
        } catch (e) {
            const message = (e as Error)?.message ?? String(e);
            setError(/reject|denied|cancel/i.test(message) ? "You declined in your wallet. Nothing was deployed." : message);
            setDeploying("");
        }
    }

    async function useExisting(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        if (!isAddress(paste.trim())) return setError("That isn't a Solana address.");
        const p = address(paste.trim());
        if (!(await isExecutable(rpc, p).catch(() => false))) return setError(`There's no program at ${short(p)} on ${cluster.name}.`);
        const st = await programStatus(rpc, p, signer!.address).catch(() => null);
        if (st && st.kind !== "missing" && !st.builtFor) return setError(`${short(p)} isn't a sigmabuffer built for this wallet, so it would reject your writes.`);
        keep(p);
        setPaste("");
    }

    const makePlanner = useCallback(
        (data: Uint8Array, opts: BufferPlannerOptions) => new SigmaBuffer(data, { ...opts, programAddress: program! }),
        [program],
    );

    return (
        <div className="sigma">
            <div className="deploy">
                {!signer ? (
                    <>
                        <p>Connect the wallet that will own the program. It will be the only one that can ever write to its buffers.</p>
                        <div className="row"><button type="button" className="btn btn-go" onClick={onConnect}>Connect wallet</button></div>
                    </>
                ) : checking ? (
                    <p>Looking for your program on {cluster.name}…</p>
                ) : program ? (
                    <>
                        <p>Your program on {cluster.name}:</p>
                        <div className="address">
                            <code>{program}</code>
                            <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(program)}>Copy</button>
                        </div>
                        <p className="row small">
                            <a className="link" href={explorerUrl(cluster, "address", program)} target="_blank" rel="noreferrer">View in explorer</a>
                            <button type="button" className="link" onClick={() => setProgram(null)}>Use a different one</button>
                        </p>
                    </>
                ) : (
                    <>
                        <p>
                            Builds a {PROGRAM_SIZE}-byte program in your browser with <code>{short(signer.address)}</code> as its only writer, and deploys it. It costs about{" "}
                            {cost === null ? "…" : sol(cost)}, almost all of it a deposit held by the program. You can close it later to get that back.
                        </p>
                        <label className="check">
                            <input type="checkbox" checked={immutable} onChange={(e) => setImmutable(e.target.checked)} disabled={!!deploying} />
                            Lock it forever, so nobody can change or remove it. Its deposit then stays locked too.
                        </label>
                        <div className="row">
                            <button type="button" className="btn btn-go" onClick={deploy} disabled={!!deploying}>Deploy my program</button>
                            {!pasting && <button type="button" className="link" onClick={() => setPasting(true)}>I already have one</button>}
                        </div>
                        {deploying && <p className="status" aria-live="polite">{deploying}</p>}
                        {pasting && (
                            <form className="existing" onSubmit={useExisting}>
                                <label htmlFor="sigma-existing">Your program's address</label>
                                <div className="row">
                                    <input id="sigma-existing" value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false} autoComplete="off" autoFocus />
                                    <button type="submit" className="btn">Use it</button>
                                </div>
                            </form>
                        )}
                    </>
                )}
                {error && <p className="error" role="alert">{error}</p>}
            </div>

            {program && (
                <Uploader
                    kind="sigmabuffer"
                    cluster={cluster}
                    rpc={rpc}
                    signer={signer}
                    programAddress={program}
                    header={0}
                    makePlanner={makePlanner}
                    onConnect={onConnect}
                    onResult={onResult}
                />
            )}
        </div>
    );
}

