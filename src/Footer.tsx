import { NANOBUFFER_PROGRAM_ADDRESS } from "@sdk";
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

/** The footer: one centred pill, the header's twin. */
export function Footer({ cluster }: { cluster?: Cluster }) {
    const links = [
        { label: "Docs", href: "/docs/" },
        { label: "GitHub", href: REPO },
        { label: "npm", href: "https://www.npmjs.com/package/@blueshift-gg/nanobuffer" },
        { label: "crates.io", href: "https://crates.io/crates/nanobuffer" },
        { label: "Audit", href: `${REPO}/blob/master/AUDIT.md` },
        { label: "Explorer", href: explorerUrl(cluster ?? CLUSTERS.mainnet, "address", NANOBUFFER_PROGRAM_ADDRESS) },
    ];
    return (
        <footer className="site">
            <div className="foot-in">
                <p className="foot-by">
                    A{" "}
                    <a className="foot-blueshift" href="https://blueshift.gg" target="_blank" rel="noopener">
                        <BlueshiftLogo />
                        Blueshift
                    </a>{" "}
                    project
                </p>
                <nav aria-label="Links">
                    {links.map((l) => (
                        <a key={l.label} href={l.href} {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {})}>{l.label}</a>
                    ))}
                </nav>
            </div>
        </footer>
    );
}
