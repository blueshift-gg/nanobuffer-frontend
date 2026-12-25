import { useState } from "react";
import { HowItWorks } from "./How";
import { Compare } from "./Compare";
import { AsciiLogo } from "./Ascii";
import { HeroCode } from "./HeroCode";
import { Footer } from "./Footer";
import { PixelIcon } from "./Pixel";
import { Stats } from "./Stats";
import { PermissionHeadline, PermissionSwitch } from "./Permission";
import type { Variant } from "./Code";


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
    return (
        <>
            <header className="bar" id="top">
                <a className="mark" href="./" aria-label="nanobuffer home">
                    <PixelIcon name="nano" size={18} />
                    nanobuffer
                </a>
                <div className="bar-right">
                    <a className="bar-link" href="/docs/">Docs</a>
                    <a className="bar-link" href="https://github.com/blueshift-gg/nanobuffer" target="_blank" rel="noopener">GitHub</a>
                    <a className="btn btn-ink" href={`/create/${variant === "sigma" ? "?program=sigmabuffer" : ""}`}>Try it</a>
                </div>
            </header>

            <main className={`page-${variant}`}>
                <section className="hero">
                    <AsciiLogo face={variant} />
                    <div className="hero-text">
                        <PermissionHeadline variant={variant} />
                        <PermissionSwitch variant={variant} onChange={setVariant} />
                        <Stats variant={variant} />
                        <HeroCode />
                    </div>
                </section>

                <section className="section" id="try" aria-labelledby="try-title">
                    <header className="rail">
                        <h2 id="try-title">Try it</h2>
                        <p className="lede">
                            {variant === "nano"
                                ? "Write something with the shared program, from your wallet. You get the deposit back when you close it."
                                : "Deploy your own program, then write with it. Only your key will ever be able to write."}
                        </p>
                    </header>
                    <div className="section-body">
                        <a className="try" href={`/create/${variant === "sigma" ? "?program=sigmabuffer" : ""}`}>
                            <ol>
                                {variant === "sigma" && <li>Deploy your copy</li>}
                                <li>Give it data</li>
                                <li>Review what will be sent</li>
                                <li>Write, and use it in your program</li>
                            </ol>
                            <span className="btn btn-go">Try {variant === "nano" ? "nanobuffer" : "sigmabuffer"}</span>
                        </a>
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

            <Footer />
        </>
    );
}
