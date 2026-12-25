import { useEffect, useRef, useState } from "react";
import type { Variant } from "./Code";
import { metrics } from "./Metrics";

/** Counts from the old value to the new one, so a switch reads as a change. */
export function useCount(target: number, ms = 450) {
    const [value, setValue] = useState(target);
    const from = useRef(target);
    useEffect(() => {
        const start = from.current;
        if (start === target || matchMedia("(prefers-reduced-motion: reduce)").matches) {
            from.current = target;
            setValue(target);
            return;
        }
        let raf = 0;
        const t0 = performance.now();
        const tick = (now: number) => {
            const k = Math.min(1, (now - t0) / ms);
            const eased = 1 - (1 - k) ** 3;
            const v = Math.round(start + (target - start) * eased);
            from.current = v;
            setValue(v);
            if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [target, ms]);
    return value;
}

function Stat({ value, label, title }: { value: number | string; label: string; title?: string }) {
    const n = useCount(typeof value === "number" ? value : 0);
    return (
        <div className="stat" title={title}>
            <dt>{label}</dt>
            <dd>{typeof value === "number" ? n : value}</dd>
        </div>
    );
}

/** The numbers that change between the two programs. */
export function Stats({ variant }: { variant: Variant }) {
    const m = metrics(variant);
    return (
        <dl className="stats" aria-live="polite">
            <Stat value={m.minUnits} label="CU per write" title={`A 1-byte write costs ${m.minUnits} CU; a full 4 KB transaction's write costs ${m.maxUnits} CU.`} />
            <Stat value={variant === "nano" ? 3 : 2} label="instructions" />
        </dl>
    );
}

