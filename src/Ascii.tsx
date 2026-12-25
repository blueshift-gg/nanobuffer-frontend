import { useEffect, useRef } from "react";
import type { Variant } from "./Code";
import { ICONS } from "./Pixel";

/** Dark to bright. */
const RAMP = " .:-=+*#%@";
const DEPTH = 1.1;
const FONT = 13;
const LINE = 14;
const FPS = 30;
/** How long the two logos take to trade places, in milliseconds. */
const SWAP = 900;
const COLORS = { nano: [0, 255, 255], sigma: [255, 0, 255] } as const;
const GREY = [112, 118, 132] as const;
const ORDER = ["nano", "sigma"] as const;

/** Where a logo rests, in logo pixels from the centre (y up, z away), and how large. */
const FRONT = { x: -0.95, y: 0.75, z: 0, scale: 1 };
const BACK = { x: 1.55, y: -1.55, z: 3.2, scale: 0.84 };
/** The side each logo swings out to as they pass, so they go round each other. */
const SWING = { x: 0.69, y: 0.72, by: 1.15 };

type Box = [number, number, number, number, number, number];

/** Each filled pixel of a 5×5 icon becomes a cube; centred on the origin, y up. */
function voxels(rows: readonly string[]): Box[] {
    const boxes: Box[] = [];
    rows.forEach((row, r) =>
        [...row].forEach((c, col) => {
            if (c !== "#") return;
            const x = col - row.length / 2, y = rows.length / 2 - r - 1;
            boxes.push([x, x + 1, y, y + 1, -DEPTH / 2, DEPTH / 2]);
        }),
    );
    return boxes;
}

const LOGOS = { nano: voxels(ICONS.nano), sigma: voxels(ICONS.sigma) };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Both logos in one scene, drawn as ASCII: each character cell casts a ray and
 * takes the glyph of the nearest face it hits, by how much light that face
 * catches. `front` is in colour up close; the other waits behind it, lower and
 * to the right, in grey. When `front` changes they swing round each other and
 * the one coming forward turns once. `preview` shows the swap before it happens.
 */
export function AsciiStage({ front, preview }: { front: Variant; preview: boolean }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const want = useRef({ front, preview });
    const changed = useRef<() => void>(() => {});
    want.current = { front, preview };
    useEffect(() => changed.current(), [front, preview]);

    useEffect(() => {
        const el = canvas.current!;
        const ctx = el.getContext("2d")!;
        const stage = el.parentElement!;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let cols = 0, rows = 0, cw = 0, width = 0, height = 0, raf = 0, visible = true, drawn = -1;
        let shown = want.current.front, swapAt = -Infinity, born = performance.now();
        let hover = 0, px = 0, py = 0, aimX = 0, aimY = 0, last = born;
        let owner = new Int8Array(0), glyph = new Int8Array(0);

        const resize = () => {
            const dpr = Math.min(devicePixelRatio || 1, 2);
            ({ width, height } = el.getBoundingClientRect());
            el.width = Math.round(width * dpr);
            el.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.font = `${FONT}px "Geist Mono", ui-monospace, monospace`;
            ctx.textBaseline = "top";
            cw = ctx.measureText("M").width || FONT * 0.6;
            cols = Math.ceil(width / cw);
            rows = Math.ceil(height / LINE);
            owner = new Int8Array(cols * rows);
            glyph = new Int8Array(cols * rows);
        };

        const frame = (now: number) => {
            const step = Math.floor((now / 1000) * FPS);
            if (!still && step === drawn) { if (visible) raf = requestAnimationFrame(frame); return; }
            drawn = step;
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            const t = still ? 0 : (now - born) / 1000;

            if (want.current.front !== shown) { shown = want.current.front; swapAt = now; }
            // 0 as the swap starts, 1 once the logos have settled.
            const raw = still ? 1 : Math.min(1, (now - swapAt) / SWAP);
            const e = inOut(raw);
            const ease = still ? 1 : 1 - Math.exp(-dt * 11);
            hover += ((want.current.preview && raw === 1 ? 1 : 0) - hover) * ease;
            px += (aimX - px) * ease * 0.6;
            py += (aimY - py) * ease * 0.6;
            // Every few seconds the waiting logo remembers its colour.
            const beat = (t + 4) % 7;
            const pulse = still || raw < 1 ? 0 : beat < 1 ? Math.sin(Math.PI * beat) ** 2 * 0.5 : 0;
            // The scene resolves out of noise as it loads, and the incoming logo flickers mid-swap.
            const noise = still ? 0 : Math.max(0, 1 - t / 0.9);

            const unit = Math.min(width, height) / 9.6;
            const logos = ORDER.map((name, i) => {
                const coming = name === shown;
                // 1 in front, 0 behind.
                const near = coming ? e : 1 - e;
                const lean = coming ? 0 : hover * 0.14;
                const f = near + lean;
                const swing = Math.sin(Math.PI * near) * SWING.by * (coming ? 1 : -1);
                const theta = (still ? 0.4 : Math.sin(t * 0.7 + i * 1.9) * mix(0.3, 0.6, near)) + px * 0.32 + (coming ? -2 * Math.PI * (1 - e) : 0);
                const tilt = -0.22 + (still ? 0 : Math.sin(t * 0.45 + i * 1.3) * 0.07) - py * 0.2;
                // How much of its own colour it shows.
                const own = Math.max(smooth(near), coming ? 0 : Math.max(hover, pulse));
                const alpha = mix(0.5, 1, own) * (coming ? 1 - 0.74 * hover : 1);
                return {
                    // While it previews, the waiting logo is drawn over the one in front.
                    boxes: LOGOS[name], near: f + (coming ? 0 : hover * 1.2),
                    x: mix(BACK.x, FRONT.x, f) + SWING.x * swing, y: mix(BACK.y, FRONT.y, f) + SWING.y * swing,
                    z: mix(BACK.z, FRONT.z, f) - (coming ? 0 : hover * 4), scale: mix(BACK.scale, FRONT.scale, f),
                    cy: Math.cos(theta), sy: Math.sin(theta), cx: Math.cos(tilt), sx: Math.sin(tilt),
                    color: `rgb(${[0, 1, 2].map((c) => Math.round(mix(GREY[c]!, COLORS[name][c]!, own))).join(" ")} / ${alpha.toFixed(3)})`,
                    flicker: Math.max(noise, coming ? Math.sin(Math.PI * raw) ** 2 * 0.3 : 0),
                };
            });

            owner.fill(-1);
            for (let r = 0; r < rows; r++) {
                const vy = -((r + 0.5) * LINE - height / 2) / unit;
                for (let c = 0; c < cols; c++) {
                    const vx = ((c + 0.5) * cw - width / 2) / unit;
                    let nearest = Infinity;
                    logos.forEach((logo, i) => {
                        const { cx, sx, cy, sy } = logo;
                        // View -> logo: undo its place and size, then the tilt (about x), then the turn (about y).
                        const local = (x: number, y: number, z: number): [number, number, number] => {
                            const y1 = y * cx + z * sx, z1 = -y * sx + z * cx;
                            return [x * cy - z1 * sy, y1, x * sy + z1 * cy];
                        };
                        const o = local((vx - logo.x) / logo.scale, (vy - logo.y) / logo.scale, (-10 - logo.z) / logo.scale);
                        const dir = local(0, 0, 1);
                        let best = Infinity, nx = 0, ny = 0, nz = 0;
                        for (const b of logo.boxes) {
                            let tmin = -Infinity, tmax = Infinity, axis = 0;
                            for (let a = 0; a < 3; a++) {
                                const d = dir[a]!, p = o[a]!, lo = b[a * 2]!, hi = b[a * 2 + 1]!;
                                if (Math.abs(d) < 1e-9) {
                                    if (p < lo || p > hi) { tmin = Infinity; break; }
                                    continue;
                                }
                                let t0 = (lo - p) / d, t1 = (hi - p) / d;
                                if (t0 > t1) [t0, t1] = [t1, t0];
                                if (t0 > tmin) { tmin = t0; axis = a; }
                                if (t1 < tmax) tmax = t1;
                            }
                            if (tmin <= tmax && tmin < best) {
                                best = tmin;
                                const s = dir[axis]! > 0 ? -1 : 1;
                                nx = axis === 0 ? s : 0; ny = axis === 1 ? s : 0; nz = axis === 2 ? s : 0;
                            }
                        }
                        const depth = best * logo.scale + logo.z;
                        if (best === Infinity || depth >= nearest) return;
                        nearest = depth;
                        const light = local(-0.35, 0.4, -0.85);
                        const lit = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]) / Math.hypot(...light);
                        owner[r * cols + c] = i;
                        glyph[r * cols + c] = 1 + Math.min(RAMP.length - 2, Math.floor((0.15 + lit * 0.85) * (RAMP.length - 1)));
                    });
                }
            }

            ctx.clearRect(0, 0, width, height);
            logos.forEach((logo, i) => {
                const other = logos[1 - i]!;
                ctx.fillStyle = logo.color;
                for (let r = 0; r < rows; r++) {
                    let line = "";
                    for (let c = 0; c < cols; c++) {
                        const at = r * cols + c;
                        let ch = owner[at] === i ? RAMP[glyph[at]!]! : " ";
                        // A clear edge round the nearer logo, where it covers this one.
                        if (ch !== " " && other.near > logo.near && (
                            owner[at - 1] === 1 - i || owner[at + 1] === 1 - i || owner[at - 2] === 1 - i || owner[at + 2] === 1 - i ||
                            owner[at - cols] === 1 - i || owner[at + cols] === 1 - i)) ch = " ";
                        if (ch !== " " && logo.flicker > 0 && Math.random() < logo.flicker) ch = Math.random() < 0.45 ? " " : RAMP[2 + Math.floor(Math.random() * (RAMP.length - 2))]!;
                        line += ch;
                    }
                    if (line.trim()) ctx.fillText(line, 0, r * LINE);
                }
            });
            if (!still && visible) raf = requestAnimationFrame(frame);
        };

        const run = () => {
            cancelAnimationFrame(raf);
            if (still) frame(performance.now());
            else if (visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
        };
        const onMove = (ev: PointerEvent) => {
            if (ev.pointerType === "touch") return;
            const box = stage.getBoundingClientRect();
            aimX = ((ev.clientX - box.left) / box.width) * 2 - 1;
            aimY = ((ev.clientY - box.top) / box.height) * 2 - 1;
        };
        const onLeave = () => { aimX = 0; aimY = 0; };
        const io = new IntersectionObserver(([entry]) => { visible = !!entry?.isIntersecting; run(); });
        const ro = new ResizeObserver(() => { resize(); drawn = -1; if (still) frame(performance.now()); });
        resize();
        io.observe(el);
        ro.observe(el);
        stage.addEventListener("pointermove", onMove);
        stage.addEventListener("pointerleave", onLeave);
        document.addEventListener("visibilitychange", run);
        document.fonts?.ready.then(() => { resize(); born = performance.now(); run(); });
        changed.current = () => { if (still) { drawn = -1; frame(performance.now()); } };
        run();
        return () => {
            cancelAnimationFrame(raf);
            io.disconnect();
            ro.disconnect();
            stage.removeEventListener("pointermove", onMove);
            stage.removeEventListener("pointerleave", onLeave);
            document.removeEventListener("visibilitychange", run);
        };
    }, []);

    return <canvas ref={canvas} className="ascii" aria-hidden="true" />;
}
