import { SIGMABUFFER_DEPOSIT } from "@blueshift-gg/sigmabuffer";
import { metrics } from "./Metrics";
import { PixelIcon } from "./Pixel";
import { sol } from "./solana";
import type { Variant } from "./Code";

const ROWS = ["Who can write", "Program", "Account holds", "Your program checks", "Setup", "Program size", "Per write"];

/** nanobuffer and sigmabuffer side by side: the facts that decide between them. */
export function Compare({ variant, onPick }: { variant: Variant; onPick: (v: Variant) => void }) {
    const nano = metrics("nano");
    const sigma = metrics("sigma");
    const cards: [Variant, string, string, string[]][] = [
        ["nano", "nanobuffer", "Shared. Nothing to deploy.", ["Any wallet, its own buffers", "One shared program", "32-byte authority + data", "The bytes", "None", `${nano.bytes} bytes`, nano.units]],
        ["sigma", "sigmabuffer", "Yours. One key writes.", ["One key, compiled in", "Your own copy", "Just your data", "The account's owner", `One deploy, ${sol(SIGMABUFFER_DEPOSIT)}`, `${sigma.bytes} bytes`, sigma.units]],
    ];
    return (
        <div className="compare">
            {cards.map(([v, name, line, values]) => (
                <button key={v} type="button" className={`compare-card page-${v}${v === variant ? " on" : ""}`} aria-pressed={v === variant} onClick={() => onPick(v)}>
                    <span className="compare-name"><PixelIcon name={v} size={18} /> {name}</span>
                    <span className="compare-line">{line}</span>
                    <dl>
                        {ROWS.map((label, i) => (
                            <div key={label}><dt>{label}</dt><dd>{values[i]}</dd></div>
                        ))}
                    </dl>
                </button>
            ))}
        </div>
    );
}
