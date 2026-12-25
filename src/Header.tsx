import { useEffect, useState, type ReactNode } from "react";
import { PixelIcon } from "./Pixel";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

/** The site header: full width at the top of the page, a floating pill once you scroll. */
export function Header({ current, children }: { current?: "docs"; children: ReactNode }) {
    const [scrolled, setScrolled] = useState(false);
    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 24);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        return () => window.removeEventListener("scroll", onScroll);
    }, []);
    return (
        <header className={`bar${scrolled ? " scrolled" : ""}`} id="top">
            <div className="bar-in">
                <a className="mark" href="/" aria-label="nanobuffer home">
                    <PixelIcon name="nano" size={18} />
                    nanobuffer
                </a>
                <nav className="bar-right">
                    <a className={`bar-link${current === "docs" ? " on" : ""}`} href="/docs/" aria-current={current === "docs" ? "page" : undefined}>Docs</a>
                    <a className="bar-link" href={REPO} target="_blank" rel="noopener">GitHub</a>
                    {children}
                </nav>
            </div>
        </header>
    );
}
