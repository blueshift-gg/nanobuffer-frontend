import { NANOBUFFER_PROGRAM_ADDRESS } from "@sdk";
import { PixelIcon } from "./Pixel";
import { CLUSTERS, explorerUrl, type Cluster } from "./solana";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

/** The Blueshift mark: ten 4×4 pixels, each pulsing on its own delay (as on qday.blueshift.gg). */
const BLUESHIFT_PIXELS: [number, number, number][] = [
    [0, 0, 0], [12, 0, 0.6], [4, 4, 0.9], [16, 4, 0.3], [8, 8, 0.2], [20, 8, 0.1], [4, 12, 0.5], [16, 12, 0.7], [0, 16, 0.4], [12, 16, 0.6],
];

function BlueshiftLogo({ size = 12 }: { size?: number }) {
    return (
        <svg className="bs-logo" viewBox="0 0 24 20" width={size} height={+((size * 20) / 24).toFixed(2)} aria-hidden="true">
            {BLUESHIFT_PIXELS.map(([x, y, d]) => (
                <rect key={`${x},${y}`} x={x} y={y} width={4} height={4} style={{ "--d": `${d * 0.5}s` } as React.CSSProperties} />
            ))}
        </svg>
    );
}

/** The standard Blueshift footer: product mark, "A Blueshift project", then link columns. */
export function Footer({ cluster }: { cluster?: Cluster }) {
    const columns = [
        {
            title: "Use",
            links: [
                { label: "Store with nanobuffer", href: "/#try" },
                { label: "Deploy a sigmabuffer", href: "/?program=sigmabuffer#try" },
                { label: "How it works", href: "/#how" },
                { label: "Which one?", href: "/#compare" },
            ],
        },
        {
            title: "Build",
            links: [
                { label: "npm: nanobuffer", href: "https://www.npmjs.com/package/@blueshift-gg/nanobuffer" },
                { label: "npm: sigmabuffer", href: "https://www.npmjs.com/package/@blueshift-gg/sigmabuffer" },
                { label: "crates.io: nanobuffer", href: "https://crates.io/crates/nanobuffer" },
                { label: "crates.io: sigmabuffer", href: "https://crates.io/crates/sigmabuffer" },
            ],
        },
        {
            title: "Source",
            links: [
                { label: "Docs", href: "/docs/" },
                { label: "GitHub", href: REPO },
                { label: "Audit notes", href: `${REPO}/blob/main/AUDIT.md` },
                { label: "Program on explorer", href: explorerUrl(cluster ?? CLUSTERS.mainnet, "address", NANOBUFFER_PROGRAM_ADDRESS) },
            ],
        },
    ];
    return (
        <footer className="site">
            <div className="foot-grid">
                <div className="foot-brand">
                    <a className="mark" href="/" aria-label="nanobuffer home">
                        <PixelIcon name="nano" size={18} />
                        nanobuffer
                    </a>
                    <p className="foot-by">
                        A{" "}
                        <a className="foot-blueshift" href="https://blueshift.gg" target="_blank" rel="noopener">
                            <BlueshiftLogo />
                            Blueshift
                        </a>{" "}
                        project
                    </p>
                </div>
                {columns.map((c) => (
                    <nav key={c.title} className="foot-col" aria-label={c.title}>
                        <h2>{c.title}</h2>
                        <ul>
                            {c.links.map((l) => (
                                <li key={l.label}>
                                    <a href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>{l.label}</a>
                                </li>
                            ))}
                        </ul>
                    </nav>
                ))}
            </div>
        </footer>
    );
}
