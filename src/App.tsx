import { useCallback, useEffect, useMemo, useState } from "react";
import { createSolanaRpc, type Address } from "@solana/kit";
import { NANOBUFFER_PROGRAM_ADDRESS, NanoBuffer, type BufferPlannerOptions } from "@sdk";
import { CLUSTERS, isExecutable, type BatchSigner, type ClusterId } from "./solana";
import { SigmaPanel } from "./Sigma";
import { Uploader } from "./Uploader";
import { WalletControl } from "./wallet";
import { HowItWorks } from "./How";
import { Compare } from "./Compare";
import { Buffers } from "./Buffers";
import { AsciiLogo } from "./Ascii";
import { HeroCode } from "./HeroCode";
import { Footer } from "./Footer";
import { PixelIcon } from "./Pixel";
import { Stats } from "./Stats";
import { PermissionHeadline, PermissionSwitch } from "./Permission";
import type { Variant } from "./Code";


const initialCluster = (): ClusterId => {
    const q = new URLSearchParams(location.search).get("cluster");
    if (q === "mainnet" || q === "devnet" || q === "localnet") return q;
    return location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "localnet" : "devnet";
};

const initialVariant = (): Variant => (new URLSearchParams(location.search).get("program") === "sigmabuffer" ? "sigma" : "nano");

export function App() {
    const [variant, setVariantState] = useState<Variant>(initialVariant);
    const setVariant = (v: Variant) => {
        setVariantState(v);
        const url = new URL(location.href);
        if (v === "sigma") url.searchParams.set("program", "sigmabuffer");
        else url.searchParams.delete("program");
        history.replaceState(null, "", url);
    };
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

    const changeCluster = (id: ClusterId) => {
        setClusterId(id);
        setSigner((s) => (s?.label === "Throwaway wallet" ? null : s));
        const url = new URL(location.href);
        url.searchParams.set("cluster", id);
        history.replaceState(null, "", url);
    };

    const makeNano = useCallback((data: Uint8Array, opts: BufferPlannerOptions) => new NanoBuffer(data, opts), []);
    const onSigner = useCallback((s: BatchSigner | null) => setSigner(s), []);
    const connect = useCallback(() => setPicking(true), []);
    const onResult = useCallback(() => setRefresh((n) => n + 1), []);

    return (
        <>
            <header className="bar" id="top">
                <a className="mark" href="./" aria-label="nanobuffer home">
                    <PixelIcon name="nano" size={18} />
                    nanobuffer
                </a>
                <div className="bar-right">
                    <a className="bar-link" href="/docs/">Docs</a>
                    <label className="cluster">
                        <span className="sr">Network</span>
                        <select value={clusterId} onChange={(e) => changeCluster(e.target.value as ClusterId)}>
                            {Object.values(CLUSTERS).map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                    </label>
                    <WalletControl cluster={cluster} rpc={rpc} signer={signer} onSigner={onSigner} open={picking} onOpenChange={setPicking} />
                </div>
            </header>

            <main className={`page-${variant}`}>
                <section className="hero">
                    <AsciiLogo face={variant} />
                    <div className="hero-text">
                        <PermissionHeadline variant={variant} />
                        <PermissionSwitch variant={variant} onChange={setVariant} />
                        <Stats variant={variant} />
                        <HeroCode variant={variant} />
                    </div>
                </section>

                <section className="section" id="try" aria-labelledby="try-title">
                    <header className="rail">
                        <h2 id="try-title">Try it</h2>
                        <p className="lede">
                            {variant === "nano"
                                ? `Store something on ${cluster.name} with the shared program. You get the deposit back when you close it.`
                                : `Deploy your own program on ${cluster.name}, then store something with it. Only your wallet will ever be able to write.`}
                        </p>
                    </header>
                    <div className="section-body">
                        {variant === "nano" ? (
                            <>
                                <div className="panel">
                                    <Uploader
                                        kind="nanobuffer"
                                        cluster={cluster}
                                        rpc={rpc}
                                        signer={signer}
                                        programAddress={NANOBUFFER_PROGRAM_ADDRESS}
                                        blocked={nanoLive === false ? `nanobuffer isn't on ${cluster.name} yet. Switch network at the top.` : undefined}
                                        header={32}
                                        makePlanner={makeNano}
                                        onConnect={connect}
                                        onResult={onResult}
                                    />
                                </div>
                                <Buffers variant="nano" cluster={cluster} rpc={rpc} signer={signer} program={nanoLive === false ? null : NANOBUFFER_PROGRAM_ADDRESS} refresh={refresh} />
                            </>
                        ) : (
                            <>
                                <div className="panel" id="deploy">
                                    <SigmaPanel cluster={cluster} rpc={rpc} signer={signer} onConnect={connect} onProgram={setSigmaProgram} onResult={onResult} />
                                </div>
                                {sigmaProgram && <Buffers variant="sigma" cluster={cluster} rpc={rpc} signer={signer} program={sigmaProgram} refresh={refresh} />}
                            </>
                        )}
                    </div>
                </section>

                <HowItWorks variant={variant} />

                <section className="section" id="compare" aria-labelledby="compare-title">
                    <header className="rail">
                        <h2 id="compare-title">Not sure which?</h2>
                        <p className="lede">Both store the same buffers. The difference is permission: who's allowed to write them.</p>
                        <button type="button" className="btn" onClick={() => { setVariant(variant === "nano" ? "sigma" : "nano"); document.getElementById("top")?.scrollIntoView({ behavior: "smooth" }); }}>
                            Switch to {variant === "nano" ? "sigmabuffer" : "nanobuffer"}
                        </button>
                    </header>
                    <div className="section-body">
                        <Compare variant={variant} />
                    </div>
                </section>
            </main>

            <Footer cluster={cluster} />
        </>
    );
}
