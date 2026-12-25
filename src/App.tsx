import { Header, programQuery, useVariant } from "./Header";
import { HowItWorks } from "./How";
import { Compare } from "./Compare";
import { AsciiLogo } from "./Ascii";
import { HeroCode } from "./HeroCode";
import { Footer } from "./Footer";
import { PermissionHeadline, PermissionExplain } from "./Permission";


export function App() {
    const [variant, setVariant] = useVariant();
    return (
        <>
            <Header variant={variant} onVariant={setVariant} />

            <main className={`page-${variant}`}>
                <section className="hero">
                    <AsciiLogo face={variant} />
                    <div className="hero-text">
                        <PermissionHeadline variant={variant} />
                        <PermissionExplain variant={variant} />
                        <div className="hero-cta">
                            <a className="btn btn-go" href={`/create/${programQuery(variant)}`}>Create a buffer</a>
                            <a className="btn" href={`/docs/${programQuery(variant)}`}>Read the docs</a>
                        </div>
                        <HeroCode />
                    </div>
                </section>

                <HowItWorks variant={variant} />

                <section className="section" id="compare" aria-labelledby="compare-title">
                    <header className="rail">
                        <h2 id="compare-title">Which program</h2>
                        <p className="lede">Same buffers. The difference is who can write them.</p>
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
