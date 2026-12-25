import { AsciiLogo } from "./Ascii";
import { Compare } from "./Compare";
import { Footer } from "./Footer";
import { Header, programQuery, useVariant } from "./Header";
import { HowItWorks } from "./How";
import { Install } from "./Install";
import { metrics } from "./Metrics";
import { PermissionSwitch } from "./Permission";

const COPY = {
    nano: {
        headline: <><span>Too big for</span> <span>a transaction?</span> <span><em>Buffer it.</em></span></>,
        text: "Write data of any size to an account your program reads. Close it and the deposit comes back.",
    },
    sigma: {
        headline: <><span>Only your key</span> <span>should write it?</span> <span><em>Deploy your own.</em></span></>,
        text: "Your own copy of the program, with your key compiled in. Your program trusts the data by who owns it.",
    },
};

/** The landing page: one claim, one sentence, three numbers, two buttons, and the logo. */
export function App() {
    const [variant, setVariant] = useVariant();
    const m = metrics(variant);
    return (
        <>
            <Header variant={variant} />
            <main className={`page-${variant}`}>
                <div className="pick"><PermissionSwitch variant={variant} onChange={setVariant} /></div>
                <section className="landing">
                <div className="pitch">
                    <h1>{COPY[variant].headline}</h1>
                    <p className="pitch-text">{COPY[variant].text}</p>
                    <div className="hero-cta">
                        <a className="btn btn-go" href={`/create/${programQuery(variant)}`}>Create a buffer</a>
                        <a className="btn" href={`/docs/${programQuery(variant)}`}>Read the docs</a>
                    </div>
                </div>
                <div className="stage"><AsciiLogo face={variant} /></div>
                </section>

                <dl className="numbers">
                    <div><dd>{m.bytes}</dd><dt>bytes, the whole program</dt></div>
                    <div><dd>{m.minUnits}–{m.maxUnits}</dd><dt>compute units per write</dt></div>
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
                    <Install />
                </section>
            </main>
            <Footer />
        </>
    );
}
