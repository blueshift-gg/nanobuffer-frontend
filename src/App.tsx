import { useEffect, useState } from "react";
import { AsciiLogo } from "./Ascii";
import { HeroCode } from "./HeroCode";
import { Footer } from "./Footer";
import { Header, programQuery, useVariant } from "./Header";
import { PermissionHeadline, PermissionExplain } from "./Permission";

/** The landing page: one screen. Everything else lives in the docs and on the create page. */
export function App() {
    const [variant, setVariant] = useVariant();
    // The logo behind the text comes forward for a moment when you switch program or copy a command.
    const [surge, setSurge] = useState(0);
    useEffect(() => {
        if (!surge) return;
        const t = setTimeout(() => setSurge(0), 1200);
        return () => clearTimeout(t);
    }, [surge]);
    const pick = (v: typeof variant) => { setVariant(v); setSurge((n) => n + 1); };
    return (
        <>
            <Header variant={variant} onVariant={pick} />
            <main className={`landing page-${variant}${surge ? " surge" : ""}`}>
                <AsciiLogo face={variant} />
                <PermissionHeadline variant={variant} />
                <PermissionExplain variant={variant} />
                <HeroCode onCopy={() => setSurge((n) => n + 1)} />
                <div className="hero-cta">
                    <a className="btn btn-go" href={`/create/${programQuery(variant)}`}>Create a buffer</a>
                    <a className="btn" href={`/docs/${programQuery(variant)}`}>Read the docs</a>
                </div>
            </main>
            <Footer />
        </>
    );
}
