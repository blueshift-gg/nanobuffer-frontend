import { useEffect, useRef } from "react";
import type { Variant } from "./Code";
import { ICONS } from "./Pixel";

/** Dark to bright. */
const RAMP = " .:-=+*#%@";
const DEPTH = 1.1;
const FONT = 13;
const LINE = 14;
/** Frames per second: low on purpose, for a stepped, retro spin. */
const FPS = 12;
const COLORS = { nano: [0, 255, 255], sigma: [255, 0, 255] } as const;

type Box = [number, number, number, number, number, number];

/** Each filled pixel of a 5×5 icon becomes a cube; centred on the origin, y up. */
function voxels(rows: readonly string[], mirror: boolean): Box[] {
    const boxes: Box[] = [];
    rows.forEach((row, r) =>
        [...row].forEach((c, col) => {
            if (c !== "#") return;
            const w = row.length, h = rows.length;
            const x = (mirror ? w - 1 - col : col) - w / 2;
            const y = h / 2 - r - 1;
            boxes.push([x, x + 1, y, y + 1, -DEPTH / 2, DEPTH / 2]);
        }),
    );
    return boxes;
}

const FRONT = voxels(ICONS.nano, false);
// Seen from behind, a shape reads mirrored: mirror sigma so it reads right.
const BACK = voxels(ICONS.sigma, true);

/**
 * The logo as a 3D coin, nanobuffer's ν on the front and sigmabuffer's σ on
 * the back, drawn as ASCII: each character cell casts a ray at the voxels and
 * picks a glyph by how much light the face it hits catches. It rocks on the
 * current page's face, and flips over when the page switches.
 */
export function AsciiLogo({ face }: { face: Variant }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const target = useRef(face === "sigma" ? Math.PI : 0);
    target.current = face === "sigma" ? Math.PI : 0;
    const redraw = useRef<() => void>(() => {});
    useEffect(() => redraw.current(), [face]);

    useEffect(() => {
        const el = canvas.current!;
        const ctx = el.getContext("2d")!;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let cols = 0, rows = 0, cw = 0, raf = 0, visible = true, drawn = -1, flip = target.current, start = performance.now();

        const resize = () => {
            const dpr = Math.min(devicePixelRatio || 1, 2);
            const { width, height } = el.getBoundingClientRect();
            el.width = Math.round(width * dpr);
            el.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.font = `${FONT}px "Geist Mono", ui-monospace, monospace`;
            ctx.textBaseline = "top";
            cw = ctx.measureText("M").width || FONT * 0.6;
            cols = Math.ceil(width / cw);
            rows = Math.ceil(height / LINE);
        };

        const frame = (now: number) => {
            // Draw only on a new frame step, and use the step's time, so the motion snaps.
            const step = Math.floor(((now - start) / 1000) * FPS);
            if (!still && step === drawn) { if (visible) raf = requestAnimationFrame(frame); return; }
            drawn = step;
            const t = step / FPS;
            // Ease the flip toward the current face, one step per frame.
            flip += still ? target.current - flip : (target.current - flip) * 0.28;
            if (Math.abs(target.current - flip) < 0.01) flip = target.current;
            const theta = flip + (still ? 0.45 : Math.sin(t * 0.7) * 0.85);
            const tilt = still ? -0.22 : -0.22 + Math.sin(t * 0.4) * 0.1;
            const front = Math.cos(theta) >= 0;
            const boxes = front ? FRONT : BACK;
            // 0 facing front (nanobuffer), 1 facing back (sigmabuffer). The colour eases
            // through violet across the turn instead of switching at edge-on.
            const turn = (1 - Math.cos(theta)) / 2;
            const w = turn * turn * (3 - 2 * turn);
            const mix = (i: 0 | 1 | 2) => Math.round(COLORS.nano[i] + (COLORS.sigma[i] - COLORS.nano[i]) * w);
            const [cr, cg, cb] = [mix(0), mix(1), mix(2)];

            // View -> object: undo the tilt (about x), then the spin (about y).
            const cy = Math.cos(theta), sy = Math.sin(theta), cx = Math.cos(tilt), sx = Math.sin(tilt);
            const toObject = (x: number, y: number, z: number): [number, number, number] => {
                const y1 = y * cx + z * sx, z1 = -y * sx + z * cx;
                return [x * cy - z1 * sy, y1, x * sy + z1 * cy];
            };
            const dir = toObject(0, 0, 1);
            const light = toObject(-0.35, 0.4, -0.85);
            const ll = Math.hypot(...light);
            light[0] /= ll; light[1] /= ll; light[2] /= ll;

            // The logo sits on the right on wide screens, centred on narrow ones.
            const { width, height } = el.getBoundingClientRect();
            const wide = width > 760;
            const size = Math.min(height * 0.95, wide ? width * 0.48 : width * 0.95);
            const unit = size / 6.5;
            const centreX = wide ? width * 0.72 : width / 2;
            const centreY = height / 2;

            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = `rgb(${cr} ${cg} ${cb})`;
            for (let r = 0; r < rows; r++) {
                let line = "";
                const vy = -((r + 0.5) * LINE - centreY) / unit;
                for (let c = 0; c < cols; c++) {
                    const vx = ((c + 0.5) * cw - centreX) / unit;
                    const o = toObject(vx, vy, -10);
                    let best = Infinity, nx = 0, ny = 0, nz = 0;
                    for (const b of boxes) {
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
                    if (best === Infinity) { line += " "; continue; }
                    const lit = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
                    line += RAMP[1 + Math.min(RAMP.length - 2, Math.floor((0.15 + lit * 0.85) * (RAMP.length - 1)))];
                }
                ctx.fillText(line, 0, r * LINE);
            }
            if (!still && visible) raf = requestAnimationFrame(frame);
        };

        const run = () => {
            cancelAnimationFrame(raf);
            if (visible && !document.hidden) raf = requestAnimationFrame(frame);
        };
        const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; run(); });
        const ro = new ResizeObserver(() => { resize(); drawn = -1; if (still) frame(performance.now()); });
        const onVisibility = () => run();
        resize();
        io.observe(el);
        ro.observe(el);
        document.addEventListener("visibilitychange", onVisibility);
        document.fonts?.ready.then(() => { resize(); run(); });
        redraw.current = () => { drawn = -1; if (still) frame(performance.now()); };
        if (still) frame(start); else run();
        return () => {
            cancelAnimationFrame(raf);
            io.disconnect();
            ro.disconnect();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, []);

    return <canvas ref={canvas} className="ascii" aria-hidden="true" />;
}
