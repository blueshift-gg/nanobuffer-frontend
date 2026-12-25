import { useState } from "react";
import { AsciiStage } from "./Ascii";
import { Compare } from "./Compare";
import { Footer } from "./Footer";
import { Header, programQuery, useVariant } from "./Header";
import { HowItWorks } from "./How";
import { Install } from "./Install";
import { metrics } from "./Metrics";
import { PixelIcon } from "./Pixel";

const TEXT = {
    nano: "Write data of any size to an account your program reads. Close it and the deposit comes back.",
    sigma: "Your own copy of the program, with your key compiled in. Only you can write to its buffers.",
};

const INFO = { nano: ["any signer", "permissionless"], sigma: ["single signer", "permissioned"] } as const;

/** The landing page: one claim, one sentence, three numbers, two buttons, and the logo. */
export function App() {
    const [variant, setVariant] = useVariant();
    const m = metrics(variant);
    const open = variant === "nano";
    const other = open ? "sigma" : "nano";
    // The waiting logo previews the switch while the pointer is on it. After a click the
    // pointer is still there, so the preview waits until it has left: the click must show.
    const [hot, setHot] = useState(false);
    const [armed, setArmed] = useState(true);
    return (
        <>
            <Header variant={variant} />
            <main className={`page-${variant}`}>
                <section className="landing">
                <div className="pitch">
                    <h1 aria-label={`${open ? "Permissionless" : "Permissioned"} data buffers.`}>
                        <span aria-hidden="true">
                            Permission
                            <em className="perm-suffix">
                                <span className={open ? "on" : ""}>less</span>
                                <span className={open ? "" : "on"}>ed</span>
                            </em>
                        </span>{" "}
                        <span aria-hidden="true">data buffers.</span>
                    </h1>
                    <p className="pitch-text">{TEXT[variant]}</p>
                    <div className="hero-cta">
                        <a className="btn btn-go" href={`/create/${programQuery(variant)}`}>Create a buffer</a>
                        <a className="btn" href={`/docs/${programQuery(variant)}`}>Read the docs</a>
                    </div>
                </div>
                <div className="stage">
                    <AsciiStage front={variant} preview={armed && hot} />
                    <p className={`deck-tag tag-front deck-${variant}`} key={variant} aria-hidden="true">
                        {variant}buffer <i>{INFO[variant][0]}</i>
                    </p>
                    <button type="button" className={`deck-switch deck-${other}${armed && hot ? " hot" : ""}`}
                        aria-label={`Looking for ${INFO[other][1]} buffers? Try ${other}buffer`}
                        onPointerEnter={() => setHot(true)} onPointerLeave={() => { setHot(false); setArmed(true); }}
                        onFocus={(e) => setHot(e.target.matches(":focus-visible"))} onBlur={() => { setHot(false); setArmed(true); }}
                        onClick={() => { setVariant(other); setArmed(false); }}>
                        <span className="deck-tag" key={other} aria-hidden="true">
                            <span className="deck-ask">Looking for {INFO[other][1]} buffers?</span>
                            <span className="deck-try"><span className="deck-ask">Try</span><span className="deck-go"><PixelIcon name={other} size={12} />{other}buffer</span></span>
                        </span>
                    </button>
                </div>
                </section>

                <dl className="numbers">
                    <div><dd>{m.bytes} bytes</dd><dt>the whole program</dt></div>
                    <div><dd>{m.minUnits}–{m.maxUnits} CU</dd><dt>per write</dt></div>
                    <div><dd>10 MB</dd><dt>in one buffer</dt></div>
                </dl>

                <HowItWorks variant={variant} />

                <section className="section" id="compare" aria-labelledby="compare-title">
                    <header className="rail">
                        <h2 id="compare-title">Which program</h2>
                        <p className="lede">Same buffers. The difference is who can write them.</p>
                    </header>
                    <Compare variant={variant} onPick={setVariant} />
                </section>

                <section className="section" id="install" aria-labelledby="install-title">
                    <header className="rail">
                        <h2 id="install-title">Install</h2>
                        <p className="lede">The SDK for your client, the crate for your program. Then follow the <a className="link" href={`/docs/${programQuery(variant)}#start`}>quickstart</a>.</p>
                    </header>
                    <Install variant={variant} />
                </section>
            </main>
            <Footer />
        </>
    );
}
