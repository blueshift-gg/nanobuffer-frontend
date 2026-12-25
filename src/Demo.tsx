import { useEffect, useState } from "react";
import { highlight, type Variant } from "./Code";
import { LangIcon } from "./LangIcon";
import { plan } from "./Metrics";
import { fmtBytes, sol } from "./solana";

const CODE: Record<Variant, { client: string; program: string }> = {
    nano: {
        client: `const nano = new NanoBuffer({ rpc });

await nano
    .write(proof, (data) => [verify(data)])
    .send([signer]);`,
        program: `// The same line, inline or from a buffer.
let proof = Data::from_instruction(inline, accounts)?;`,
    },
    sigma: {
        client: `const sigma = new SigmaBuffer(program, { rpc });

await sigma
    .write(table, { seed: "table" })
    .send([signer]);`,
        program: `// Only your key can write, so the owner is the check.
let table = SigmaBuffer::from_account_view(account, &MY_SIGMABUFFER)?;`,
    },
};

/** 32 bytes to 1 MB on a log scale, so the small sizes get as much travel as the large ones. */
const bytesAt = (slider: number) => Math.round(32 * 2 ** ((slider / 100) * 15));

type Planned = Awaited<ReturnType<typeof plan>>;

function say(variant: Variant, p: Planned) {
    const n = p.transactions;
    if (p.inline) return "Fits in one transaction, so it travels inside your instruction. No buffer, no deposit.";
    if (variant === "sigma") return `${n === 1 ? "1 transaction writes" : `${n} transactions write`} the buffer. It keeps its address; writing again sends only what changed. ${sol(p.deposit)} deposit, back when you close it.`;
    return `${n} transactions. ${n - 1 === 1 ? "The first writes" : `${n - 1} write`} the buffer${n > 2 ? " in parallel" : ""}; the last runs your instruction and closes it, returning the ${sol(p.deposit)} deposit.`;
}

/** The product in one panel: pick a size, see what the one call does, and the two lines that do it. */
export function Demo({ variant }: { variant: Variant }) {
    const [slider, setSlider] = useState(70);
    const [planned, setPlanned] = useState<Planned | null>(null);
    const [copied, setCopied] = useState("");
    const bytes = bytesAt(slider);
    useEffect(() => {
        let live = true;
        plan(variant, bytes).then((p) => live && setPlanned(p));
        return () => { live = false; };
    }, [variant, bytes]);
    const copy = (cmd: string) => {
        navigator.clipboard?.writeText(cmd);
        setCopied(cmd);
        setTimeout(() => setCopied((c) => (c === cmd ? "" : c)), 1500);
    };
    const pane = (lang: "ts" | "rust", file: string, install: string, code: string) => (
        <div className="pane">
            <div className="pane-head">
                <span><LangIcon lang={lang} size={14} /> {file}</span>
                <button type="button" onClick={() => copy(install)} aria-label={`Copy ${install}`}>{copied === install ? "Copied" : install}</button>
            </div>
            <pre><code>{highlight(code)}</code></pre>
        </div>
    );
    return (
        <div className="demo">
            <div className="demo-top">
                <label className="demo-size">
                    <span>Your data</span>
                    <output>{fmtBytes(bytes)}</output>
                    <input type="range" min={0} max={100} value={slider} onChange={(e) => setSlider(+e.target.value)} aria-valuetext={fmtBytes(bytes)} />
                </label>
                <div className={`txs${planned?.last ? " last" : ""}`} role="img" aria-label={planned ? `${planned.transactions} transactions` : undefined}>
                    {planned && Array.from({ length: planned.transactions }, (_, i) => <i key={i} />)}
                </div>
                <p className="demo-say" aria-live="polite">{planned ? say(variant, planned) : "\u00a0"}</p>
            </div>
            {pane("ts", "client.ts", "npm i @blueshift-gg/nanobuffer", CODE[variant].client)}
            {pane("rust", "program.rs", "cargo add nanobuffer", CODE[variant].program)}
        </div>
    );
}
