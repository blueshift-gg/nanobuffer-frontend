import type { Variant } from "./Code";
import { metrics } from "./Metrics";
import { useCount } from "./Stats";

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


const EXPLAIN: Record<Variant, string> = {
    nano: "One shared program anyone can use. Each buffer remembers the wallet that made it, and only that wallet can write to it or close it.",
    sigma: "Your own copy of the program, with your key compiled in. Nobody else can write to it, so a buffer holds nothing but your data.",
};

/** One sentence on the chosen program. */
export function PermissionExplain({ variant }: { variant: Variant }) {
    return (
        <p className="perm-explain">
            {(["nano", "sigma"] as const).map((v) => (
                <span key={v} className={v === variant ? "on" : ""} aria-hidden={v !== variant}>{EXPLAIN[v]}</span>
            ))}
        </p>
    );
}
