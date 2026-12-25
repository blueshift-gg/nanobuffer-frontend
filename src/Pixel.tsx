/**
 * Pixel icons in the Blueshift style: single-cell strokes on a square grid,
 * five rows tall like the Blueshift mark.
 */
export const ICONS = {
    // ν (nu): nanobuffer
    nano: [
        "##..#",
        ".#..#",
        ".#..#",
        ".###.",
        ".#...",
    ],
    // σ (sigma): sigmabuffer
    sigma: [
        ".####",
        "#..#.",
        "#..#.",
        "#..#.",
        ".##..",
    ],
} as const;

export type IconName = keyof typeof ICONS;

export function PixelIcon({ name, size = 20, className = "", title, animate = false, delay = 0 }: { name: IconName; size?: number; className?: string; title?: string; animate?: boolean; delay?: number }) {
    const rows = ICONS[name];
    const w = rows[0].length;
    const h = rows.length;
    return (
        <svg
            className={`pixel ${className}`}
            viewBox={`0 0 ${w} ${h}`}
            // `size` is the height of five rows, so every icon's pixels match.
            width={(size * w) / 5}
            height={(size * h) / 5}
            shapeRendering="crispEdges"
            role={title ? "img" : undefined}
            aria-hidden={title ? undefined : true}
            aria-label={title}
        >
            {rows.flatMap((row, y) =>
                [...row].map((c, x) =>
                    c === "#" ? (
                        <rect
                            key={`${x},${y}`}
                            x={x}
                            y={y}
                            width={1}
                            height={1}
                            className={animate ? "px-in" : undefined}
                            style={animate ? { animationDelay: `${delay + (x + y) * 45}ms` } : undefined}
                        />
                    ) : null,
                ),
            )}
        </svg>
    );
}
