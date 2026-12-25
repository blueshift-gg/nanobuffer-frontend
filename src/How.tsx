import type { Variant } from "./Code";
import { highlight } from "./Code";
import { LangIcon } from "./LangIcon";

type Step = { title: string; lang: "ts" | "rust"; text: string; code: string };

const STEPS: Record<Variant, Step[]> = {
    nano: [
        {
            title: "Send",
            lang: "ts",
            text: "Small data travels inside the transaction. Larger data is written to a buffer first; your instruction and the buffer's close then go in one transaction.",
            code: `await nano.write(proof, (data) => [{
    programAddress,
    accounts: data.accounts,
    data: data.bytes,
}]).send([signer]);`,
        },
        {
            title: "Read",
            lang: "rust",
            text: "One line either way. Your program verifies the bytes, whoever wrote them.",
            code: `let proof = Data::from_instruction(inline, accounts)?;`,
        },
        {
            title: "Recover",
            lang: "ts",
            text: "If a run dies, run it again: only what is missing is sent. Or list what holds a deposit and close it.",
            code: `const open = await nano.list(signer.address);
await nano
    .close(...open.map((b) => b.address))
    .send([signer]);`,
        },
    ],
    sigma: [
        {
            title: "Deploy, once",
            lang: "ts",
            text: "The writer's address is compiled into the program; any wallet can deploy it. Or deploy it from the create page.",
            code: `const sigma = await SigmaBuffer
    .deploy({ authority: signer.address }, { rpc })
    .send([signer]);`,
        },
        {
            title: "Publish",
            lang: "ts",
            text: "One account at a fixed address. Publishing again sends only the chunks that changed.",
            code: `const buffer = await sigma
    .write(table, { seed: "table" })
    .send([signer]);`,
        },
        {
            title: "Read",
            lang: "rust",
            text: "Only your key can write, so checking that your program owns the account is the whole check.",
            code: `let table = SigmaBuffer::from_account_view(
    buffer,
    &MY_SIGMABUFFER,
)?;`,
        },
    ],
};

export function HowItWorks({ variant }: { variant: Variant }) {
    return (
        <section className="section" id="how" aria-labelledby="how-title">
            <header className="rail">
                <h2 id="how-title">How it works</h2>
                <p className="lede">{variant === "nano" ? "Send from your app, read in your program. The deposit comes back in the same transaction." : "Deploy once. Then publish from your backend and read in your program."}</p>
                <p className="rail-note">
                    Every option and error is in the <a className="link" href="/docs/">docs</a>.
                </p>
            </header>
            <ol className="how section-body">
                {STEPS[variant].map((s, i) => (
                    <li key={s.title}>
                        <div>
                            <span className="how-n">0{i + 1}</span>
                            <h3>{s.title}</h3>
                            <p>{s.text}</p>
                        </div>
                        <div className="code-win">
                            <div className="code-head"><LangIcon lang={s.lang} size={14} /> {s.lang === "ts" ? "client.ts" : "program.rs"}</div>
                            <pre><code>{highlight(s.code)}</code></pre>
                        </div>
                    </li>
                ))}
            </ol>
        </section>
    );
}
