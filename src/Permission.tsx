import type { Variant } from "./Code";
import { metrics } from "./Metrics";
import { useCount } from "./Stats";
import { PixelIcon } from "./Pixel";

/** "Permissionless / Permissioned data buffers in N bytes": the suffix rolls and the size counts when you switch. */
export function PermissionHeadline({ variant }: { variant: Variant }) {
    const bytes = useCount(metrics(variant).bytes);
    const open = variant === "nano";
    return (
        <h1 className="perm-h1" aria-label={`${open ? "Permissionless" : "Permissioned"} data buffers in ${metrics(variant).bytes} bytes.`}>
            <span className="perm-word" aria-hidden="true">
                Permission
                <span className="perm-suffix">
                    <span className={open ? "on" : ""}>less</span>
                    <span className={open ? "" : "on"}>ed</span>
                </span>
            </span>{" "}
            <span aria-hidden="true">data buffers</span>{" "}
            <span aria-hidden="true">in <span className="perm-bytes">{bytes}</span>{"\u00a0"}bytes.</span>
        </h1>
    );
}

const OPTIONS: { variant: Variant; label: string; name: string }[] = [
    { variant: "nano", label: "Any signer", name: "nanobuffer" },
    { variant: "sigma", label: "Single signer", name: "sigmabuffer" },
];

const EXPLAIN: Record<Variant, string> = {
    nano: "One shared program anyone can use. Each buffer remembers the wallet that made it, and only that wallet can write to it or close it.",
    sigma: "Your own copy of the program, with your key compiled in. Nobody else can write to it, so a buffer holds nothing but your data.",
};

/** The switch: one control, two positions, a thumb that slides between them. */
export function PermissionSwitch({ variant, onChange }: { variant: Variant; onChange: (v: Variant) => void }) {
    const onKey = (e: React.KeyboardEvent) => {
        if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        const next: Variant = variant === "nano" ? "sigma" : "nano";
        onChange(next);
        (e.currentTarget.querySelector(`[data-v="${next}"]`) as HTMLElement | null)?.focus();
    };
    return (
        <div className="perm">
            <div className={`perm-switch at-${variant}`} role="radiogroup" aria-label="Who can sign writes" onKeyDown={onKey}>
                <span className="perm-thumb" aria-hidden="true" />
                {OPTIONS.map((o) => {
                    const on = o.variant === variant;
                    return (
                        <button key={o.variant} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-v={o.variant} className={`perm-opt${on ? " on" : ""}`} onClick={() => onChange(o.variant)}>
                            <PixelIcon key={on ? "on" : "off"} name={o.variant} size={24} animate={on} />
                            <span className="perm-text">
                                <span className="perm-name">{o.name}</span>
                                <span className="perm-label">{o.label}</span>
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="perm-explain">
                {OPTIONS.map((o) => (
                    <span key={o.variant} className={o.variant === variant ? "on" : ""} aria-hidden={o.variant !== variant}>{EXPLAIN[o.variant]}</span>
                ))}
            </p>
        </div>
    );
}
