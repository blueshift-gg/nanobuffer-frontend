import { SIGMABUFFER_DEPOSIT } from "@sdk/sigma";
import { metrics } from "./Metrics";
import { PixelIcon } from "./Pixel";
import { sol } from "./solana";
import type { Variant } from "./Code";

/** nanobuffer and sigmabuffer side by side: the facts that decide between them. */
export function Compare({ variant }: { variant: Variant }) {
    const nano = metrics("nano");
    const sigma = metrics("sigma");
    const rows: [string, React.ReactNode, React.ReactNode][] = [
        ["Access", "Permissionless: any wallet makes buffers it alone can write", "Permissioned: only your key can write"],
        ["Program", "One shared program", "Your own, deployed from your browser"],
        ["Buffer", "32-byte authority, then your data", "Just your data"],
        ["Your program checks", "The bytes themselves", "That your program owns the account"],
        ["Setup", "None", `One deploy, about ${sol(SIGMABUFFER_DEPOSIT)}, mostly a deposit`],
        ["Program size", `${nano.bytes} bytes`, `${sigma.bytes} bytes`],
        ["Per write", nano.units, sigma.units],
        ["In code", <code>new NanoBuffer(options)</code>, <code>new SigmaBuffer(program, options)</code>],
    ];
    return (
        <div className="compare-wrap">
            <table className={`compare pick-${variant}`}>
                <thead>
                    <tr>
                        <td />
                        <th scope="col" className="c-nano"><PixelIcon name="nano" size={16} /> nanobuffer</th>
                        <th scope="col" className="c-sigma"><PixelIcon name="sigma" size={16} /> sigmabuffer</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([label, a, b]) => (
                        <tr key={label}>
                            <th scope="row">{label}</th>
                            <td className="c-nano">{a}</td>
                            <td className="c-sigma">{b}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
