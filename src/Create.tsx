import { useCallback, useEffect, useMemo, useState } from "react";
import { createSolanaRpc, type Address } from "@solana/kit";
import { NANOBUFFER_PROGRAM_ADDRESS } from "@sdk";
import { CLUSTERS, isExecutable, type BatchSigner, type ClusterId } from "./solana";
import { SigmaPanel } from "./Sigma";
import { Uploader } from "./Uploader";
import { WalletControl, short } from "./wallet";
import { Buffers } from "./Buffers";
import { Footer } from "./Footer";
import { PixelIcon } from "./Pixel";
import { PermissionSwitch } from "./Permission";
import type { Variant } from "./Code";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

const query = () => new URLSearchParams(location.search);
const initialCluster = (): ClusterId => {
    const q = query().get("cluster");
    if (q === "mainnet" || q === "devnet" || q === "localnet") return q;
    return location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "localnet" : "devnet";
};
const remember = (name: string, value: string | null) => {
    const url = new URL(location.href);
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
    history.replaceState(null, "", url);
};

/** One flow, top to bottom: pick a program, check you can use it, give it data, review, write, use it. */
export function Create() {
    const [variant, setVariant] = useState<Variant>(() => (query().get("program") === "sigmabuffer" ? "sigma" : "nano"));
    const [clusterId, setClusterId] = useState<ClusterId>(initialCluster);
    const [signer, setSigner] = useState<BatchSigner | null>(null);
    const [picking, setPicking] = useState(false);
    const [nanoLive, setNanoLive] = useState<boolean | null>(null);
    const [sigmaProgram, setSigmaProgram] = useState<Address | null>(null);
    const [refresh, setRefresh] = useState(0);
    const cluster = CLUSTERS[clusterId];
    const rpc = useMemo(() => createSolanaRpc(cluster.url), [cluster]);

    useEffect(() => {
        setNanoLive(null);
        let live = true;
        isExecutable(rpc, NANOBUFFER_PROGRAM_ADDRESS)
            .then((ok) => live && setNanoLive(ok))
            .catch(() => live && setNanoLive(false));
        return () => { live = false; };
    }, [rpc]);

    const pick = (v: Variant) => {
        setVariant(v);
        remember("program", v === "sigma" ? "sigmabuffer" : null);
    };
    const changeCluster = (id: ClusterId) => {
        setClusterId(id);
        setSigner((s) => (s?.label === "Throwaway wallet" ? null : s));
        remember("cluster", id);
    };
    const onSigner = useCallback((s: BatchSigner | null) => setSigner(s), []);
    const connect = useCallback(() => setPicking(true), []);
    const onResult = useCallback(() => setRefresh((n) => n + 1), []);

    const nano = variant === "nano";
    const programReady = nano ? nanoLive === true : !!sigmaProgram;
    const checks: { ok: boolean | null; text: React.ReactNode }[] = [
        {
            ok: nano ? nanoLive : sigmaProgram ? true : null,
            text: nano
                ? nanoLive === null
                    ? `Looking for nanobuffer on ${cluster.name}…`
                    : nanoLive
                      ? `nanobuffer is live on ${cluster.name}.`
                      : `nanobuffer isn't on ${cluster.name} yet. Pick another network.`
                : sigmaProgram
                  ? <>Your program <code>{short(sigmaProgram)}</code> is live on {cluster.name}.</>
                  : "Your own program: you deploy it in the next step.",
        },
        { ok: signer ? true : null, text: signer ? <>Wallet <code>{short(signer.address)}</code> signs and pays.</> : "No wallet connected yet." },
    ];

    return (
        <>
            <header className="bar" id="top">
                <a className="mark" href="/" aria-label="nanobuffer home">
                    <PixelIcon name="nano" size={18} />
                    nanobuffer
                </a>
                <div className="bar-right">
                    <a className="bar-link" href="/docs/">Docs</a>
                    <a className="bar-link" href={REPO} target="_blank" rel="noopener">GitHub</a>
                    <WalletControl cluster={cluster} rpc={rpc} signer={signer} onSigner={onSigner} open={picking} onOpenChange={setPicking} />
                </div>
            </header>

            <main className={`create page-${variant}`}>
                <header className="create-head">
                    <h1>Put data onchain</h1>
                    <p className="lede">
                        Pick a program, review what will be sent, and write from your wallet. The deposit comes back when you close the buffer. In your own code this is{" "}
                        <a className="link" href="/docs/#start">one call</a>.
                    </p>
                </header>

                <div className="panel">
                    <ol className="steps steps-open" aria-label="Set up">
                        <li className="step done">
                            <h3>Program</h3>
                            <PermissionSwitch variant={variant} onChange={pick} />
                        </li>
                        <li className={`step ${programReady && signer ? "done" : ""}`}>
                            <h3>Checks</h3>
                            <label className="cluster">
                                <span className="sr">Network</span>
                                <select value={clusterId} onChange={(e) => changeCluster(e.target.value as ClusterId)}>
                                    {Object.values(CLUSTERS).map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </label>
                            <ul className="checks" aria-live="polite">
                                {checks.map((c, i) => (
                                    <li key={i} className={c.ok ? "ok" : c.ok === false ? "no" : ""}>{c.text}</li>
                                ))}
                            </ul>
                        </li>
                    </ol>
                    {nano ? (
                        <Uploader
                            start={2}
                            kind="nanobuffer"
                            cluster={cluster}
                            rpc={rpc}
                            signer={signer}
                            programAddress={NANOBUFFER_PROGRAM_ADDRESS}
                            blocked={nanoLive === false ? `nanobuffer isn't on ${cluster.name} yet. Pick another network above.` : undefined}
                            onConnect={connect}
                            onResult={onResult}
                        />
                    ) : (
                        <SigmaPanel cluster={cluster} rpc={rpc} signer={signer} onConnect={connect} onProgram={setSigmaProgram} onResult={onResult} />
                    )}
                </div>

                {(nano ? nanoLive !== false : !!sigmaProgram) && (
                    <Buffers variant={variant} cluster={cluster} rpc={rpc} signer={signer} program={nano ? NANOBUFFER_PROGRAM_ADDRESS : sigmaProgram} refresh={refresh} />
                )}
            </main>

            <Footer cluster={cluster} />
        </>
    );
}
