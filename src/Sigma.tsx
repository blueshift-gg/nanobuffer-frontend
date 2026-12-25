import { useCallback, useEffect, useState } from "react";
import { address, isAddress, type Address } from "@solana/kit";
import { getSigmaBufferDeployment, LOADER_PROGRAM_SIZE, LOADER_PROGRAMDATA_HEADER, rentExemption, SigmaBuffer, type BufferPlannerOptions } from "@sdk";
import { sigmaProgramInfo, type SigmaProgramInfo } from "./accounts";
import { errorMessage, explorerUrl, isExecutable, land, signBatch, sol, type BatchSigner, type Cluster, type Rpc } from "./solana";
import { Uploader, type UploaderProps } from "./Uploader";
import { short } from "./wallet";

const PROGRAM_SIZE = 456;
const ZERO_ADDRESS = "11111111111111111111111111111111";
const key = (cluster: Cluster, wallet: string) => `sigmabuffer:${cluster.id}:${wallet}`;

/** The program this browser last deployed (or picked) with this wallet. */
function remembered(cluster: Cluster, wallet: string): Address | null {
    try {
        const v = localStorage.getItem(key(cluster, wallet));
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
    /** The program your wallet can write to, for the buffer list. */
    onProgram: (program: Address | null) => void;
    onResult?: UploaderProps["onResult"];
}

type Found = { program: Address; info: SigmaProgramInfo | null };

export function SigmaPanel({ cluster, rpc, signer, onConnect, onProgram, onResult }: SigmaProps) {
    const [found, setFoundState] = useState<Found | null>(null);
    const wallet = signer?.address ?? null;
    const canWrite = !!found && !!wallet && found.info?.writer === wallet;
    const setFound = useCallback((f: Found | null) => setFoundState(f), []);
    useEffect(() => onProgram(canWrite ? found!.program : null), [canWrite, found, onProgram]);

    const [checking, setChecking] = useState(false);
    const [writer, setWriter] = useState("");
    const [immutable, setImmutable] = useState(false);
    const [deploying, setDeploying] = useState("");
    const [error, setError] = useState("");
    const [paste, setPaste] = useState("");
    const [pasting, setPasting] = useState(false);

    const lookUp = useCallback(async (program: Address): Promise<Found> => ({ program, info: await sigmaProgramInfo(rpc, program).catch(() => null) }), [rpc]);

    useEffect(() => {
        setFound(null);
        setError("");
        setWriter(wallet ?? "");
        if (!wallet) return;
        let live = true;
        const saved = remembered(cluster, wallet);
        if (!saved) return;
        setChecking(true);
        (async () => ((await isExecutable(rpc, saved).catch(() => false)) ? lookUp(saved) : null))()
            .then((f) => live && f && setFound(f))
            .finally(() => live && setChecking(false));
        return () => { live = false; };
    }, [cluster, rpc, wallet]); // eslint-disable-line react-hooks/exhaustive-deps

    // Rent is a fixed formula (the SDK's rentExemption), so no RPC calls for it.
    const cost = rentExemption(LOADER_PROGRAM_SIZE) + rentExemption(LOADER_PROGRAMDATA_HEADER + PROGRAM_SIZE) + 5_000n; // one transaction, one signature

    const writerAddress = writer.trim();
    const writerOk = isAddress(writerAddress) && writerAddress !== ZERO_ADDRESS;
    const writerIsWallet = writerAddress === wallet;

    const keep = (f: Found) => {
        setFound(f);
        try {
            localStorage.setItem(key(cluster, wallet!), f.program);
        } catch {}
    };

    async function deploy() {
        if (!signer) return;
        if (!writerOk) return setError("The writer must be a Solana address.");
        setError("");
        try {
            setDeploying("Building your program…");
            // The program and the loader's scratch buffer live at addresses derived from
            // your wallet, so your wallet is the transaction's only signer.
            const d = await getSigmaBufferDeployment({
                authority: address(writerAddress),
                deployer: { address: signer.address } as Parameters<typeof getSigmaBufferDeployment>[0]["deployer"],
                rent: rentExemption,
                immutable,
            });
            const { value: balance } = await rpc.getBalance(signer.address, { commitment: "confirmed" }).send();
            if (balance < cost) throw new Error(`Deploying needs about ${sol(cost)}, and this wallet has ${sol(balance)} on ${cluster.name}.`);
            setDeploying("Approve the deploy in your wallet.");
            const signed = await signBatch(rpc, signer, d.transactions, []);
            setDeploying("Deploying it…");
            for (const tx of signed.transactions) await land(rpc, tx, signed.lastValidBlockHeight, "deploy");
            setDeploying("");
            keep({ program: d.programAddress, info: { programData: d.programDataAddress, writer: address(writerAddress), upgradeAuthority: immutable ? null : signer.address, lamports: 0n } });
        } catch (e) {
            setError(errorMessage(e, "You declined in your wallet. Nothing was deployed."));
            setDeploying("");
        }
    }

    async function useExisting(e: React.FormEvent) {
        e.preventDefault();
        setError("");
        if (!isAddress(paste.trim())) return setError("That isn't a Solana address.");
        const p = address(paste.trim());
        if (!(await isExecutable(rpc, p).catch(() => false))) return setError(`There's no program at ${short(p)} on ${cluster.name}.`);
        const f = await lookUp(p);
        if (f.info && !f.info.writer) return setError(`${short(p)} isn't a sigmabuffer program.`);
        keep(f);
        setPaste("");
        setPasting(false);
    }

    const makePlanner = useCallback(
        (data: Uint8Array, opts: BufferPlannerOptions) => new SigmaBuffer(data, { ...opts, programAddress: found!.program }),
        [found],
    );

    const foundWriter = found?.info?.writer ?? null;

    return (
        <div className="sigma">
            <div className="deploy">
                {!signer ? (
                    <>
                        <p>Connect the wallet that will deploy the program and pay its deposit. You choose who can write to it next.</p>
                        <div className="row"><button type="button" className="btn btn-go" onClick={onConnect}>Connect wallet</button></div>
                    </>
                ) : checking ? (
                    <p>Looking for your program on {cluster.name}…</p>
                ) : found ? (
                    <>
                        <p>Your program on {cluster.name}:</p>
                        <div className="address">
                            <code>{found.program}</code>
                            <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(found.program)}>Copy</button>
                        </div>
                        {foundWriter && !canWrite && (
                            <p className="note">
                                Only <code>{short(foundWriter)}</code> can write to it, so uploads come from code that holds that key, not from this wallet. See{" "}
                                <a className="link" href="/docs/#sigmabuffer">the docs</a>.
                            </p>
                        )}
                        <p className="row small">
                            <a className="link" href={explorerUrl(cluster, "address", found.program)} target="_blank" rel="noreferrer">View in explorer</a>
                            <button type="button" className="link" onClick={() => setFound(null)}>Use a different one</button>
                        </p>
                    </>
                ) : (
                    <>
                        <div className="writer">
                            <label htmlFor="sigma-writer">Who can write to it</label>
                            <div className="row">
                                <input
                                    id="sigma-writer"
                                    value={writer}
                                    onChange={(e) => setWriter(e.target.value)}
                                    spellCheck={false}
                                    autoComplete="off"
                                    aria-invalid={writer !== "" && !writerOk}
                                    disabled={!!deploying}
                                />
                                {!writerIsWallet && (
                                    <button type="button" className="link" onClick={() => setWriter(wallet!)} disabled={!!deploying}>Use my wallet</button>
                                )}
                            </div>
                            <p className="hint">
                                {writerIsWallet
                                    ? "Your wallet. To write from a server or script instead, paste the address of the key it signs with."
                                    : writerOk
                                      ? "Only this address will ever be able to write. Your wallet just deploys the program and pays for it."
                                      : "Paste a Solana address."}
                            </p>
                        </div>
                        <p>
                            Builds a {PROGRAM_SIZE}-byte program in your browser with {writerOk ? <code>{short(writerAddress)}</code> : "that address"} as its only writer, and deploys it from
                            your wallet. It costs about {sol(cost)}, almost all of it a deposit held by the program. Your wallet can close it later to get that back.
                        </p>
                        <label className="check">
                            <input type="checkbox" checked={immutable} onChange={(e) => setImmutable(e.target.checked)} disabled={!!deploying} />
                            Lock it forever, so nobody can change or remove it. Its deposit then stays locked too.
                        </label>
                        <div className="row">
                            <button type="button" className="btn btn-go" onClick={deploy} disabled={!!deploying || !writerOk}>Deploy my program</button>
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

            {found && canWrite && (
                <Uploader
                    kind="sigmabuffer"
                    cluster={cluster}
                    rpc={rpc}
                    signer={signer}
                    programAddress={found.program}
                    header={0}
                    makePlanner={makePlanner}
                    onConnect={onConnect}
                    onResult={onResult}
                />
            )}
        </div>
    );
}
