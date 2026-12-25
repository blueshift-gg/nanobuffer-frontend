import { AsciiLogo } from "./Ascii";
import { Footer } from "./Footer";
import { Header, programQuery, useVariant } from "./Header";
import { metrics } from "./Metrics";

const COPY = {
    nano: {
        headline: <><span><em>10 MB</em> through</span> <span>a 1,232-byte</span> <span>transaction.</span></>,
        text: "A shared program that hands your program data of any size. One call in your client, one line onchain.",
    },
    sigma: {
        headline: <><span>Onchain data</span> <span>only <em>your key</em></span> <span>can write.</span></>,
        text: "Your own copy of the program, with your key compiled in. Publish once, update only what changed, and your program trusts it by owner.",
    },
};

/** The landing page: one claim, one sentence, three numbers, two buttons, and the logo. */
export function App() {
    const [variant, setVariant] = useVariant();
    const m = metrics(variant);
    return (
        <>
            <Header variant={variant} onVariant={setVariant} />
            <main className={`landing page-${variant}`}>
                <div className="pitch">
                    <h1>{COPY[variant].headline}</h1>
                    <p className="pitch-text">{COPY[variant].text}</p>
                    <ul className="facts">
                        <li><b>{m.bytes}-byte</b> program</li>
                        <li><b>{m.units}</b> per write</li>
                        <li>Deposit <b>refunded</b> on close</li>
                    </ul>
                    <div className="hero-cta">
                        <a className="btn btn-go" href={`/create/${programQuery(variant)}`}>Create a buffer</a>
                        <a className="btn" href={`/docs/${programQuery(variant)}`}>Read the docs</a>
                    </div>
                </div>
                <div className="stage"><AsciiLogo face={variant} /></div>
            </main>
            <Footer />
        </>
    );
}
