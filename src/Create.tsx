import { useCallback, useEffect, useMemo, useState } from "react";
import { createSolanaRpc, type Address } from "@solana/kit";
import { NANOBUFFER_PROGRAM_ADDRESS } from "@sdk";
import { CLUSTERS, isExecutable, type BatchSigner, type ClusterId } from "./solana";
import { SigmaPanel } from "./Sigma";
import { Uploader } from "./Uploader";
import { WalletControl } from "./wallet";
import { Buffers } from "./Buffers";
import { Card } from "./Card";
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

/** One flow, top to bottom, a card per stage: program, data, review, write. */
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
    // Said only when it matters: the shared program isn't on this network.
    const missing = nano && nanoLive === false;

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

                {missing && (
                    <div className="banner no" role="alert">
                        <b>nanobuffer isn't on {cluster.name} yet</b>
                        <span>Pick another network below, or use sigmabuffer, which you deploy yourself.</span>
                    </div>
                )}

                <Card title="Program" text="Who is allowed to write: any wallet, or one key only." badge={nano ? "nanobuffer" : "sigmabuffer"} state="ok">
                    <PermissionSwitch variant={variant} onChange={pick} />
                    <div className="fields">
                        <label>
                            <span>Network</span>
                            <span className="cluster">
                                <select value={clusterId} onChange={(e) => changeCluster(e.target.value as ClusterId)}>
                                    {Object.values(CLUSTERS).map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </select>
                            </span>
                        </label>
                        <label>
                            <span>Wallet, which signs and pays</span>
                            <input className="field mono" readOnly disabled value={signer?.address ?? ""} placeholder="Connect a wallet in the header" />
                        </label>
                    </div>
                </Card>

                {nano ? (
                    <Uploader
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

                {(nano ? nanoLive !== false : !!sigmaProgram) && (
                    <Buffers variant={variant} cluster={cluster} rpc={rpc} signer={signer} program={nano ? NANOBUFFER_PROGRAM_ADDRESS : sigmaProgram} refresh={refresh} />
                )}
            </main>

            <Footer cluster={cluster} />
        </>
    );
}
