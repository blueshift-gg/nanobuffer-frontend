import type { Variant } from "./Code";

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
