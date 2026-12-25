import { Demo } from "./Demo";
import { Footer } from "./Footer";
import { Header, programQuery, useVariant } from "./Header";
import { metrics } from "./Metrics";

const HEADLINE = {
    nano: <>Send your program more than a <em>transaction</em> can hold.</>,
    sigma: <>Publish data only <em>your key</em> can write.</>,
};

/** The landing page: what it does, what one call costs, and the two lines of code. */
export function App() {
    const [variant, setVariant] = useVariant();
    const m = metrics(variant);
    return (
        <>
            <Header variant={variant} onVariant={setVariant} />
            <main className={`landing page-${variant}`}>
                <div className="pitch">
                    <h1>{HEADLINE[variant]}</h1>
                    <ul className="facts">
                        <li><b>{m.bytes}-byte</b> program</li>
                        <li><b>{m.units}</b> per write</li>
                        <li>Deposit <b>back</b> on close</li>
                    </ul>
                    <div className="hero-cta">
                        <a className="btn btn-go" href={`/create/${programQuery(variant)}`}>Create a buffer</a>
                        <a className="btn" href={`/docs/${programQuery(variant)}`}>Read the docs</a>
                    </div>
                </div>
                <Demo variant={variant} />
            </main>
            <Footer />
        </>
    );
}
