import type { Variant } from "./Code";
import { highlight } from "./Code";
import { LangIcon } from "./LangIcon";

type Step = { title: string; lang: "ts" | "rust"; text: string; code: string };

const STEPS: Record<Variant, Step[]> = {
    nano: [
        {
            title: "Upload",
            lang: "ts",
            text: "Your app writes every chunk at once, resends what doesn't land, and checks the sha256.",
            code: `const buf = await NanoBuffer.create(data, { authority });
await buf.upload({ send, read });`,
        },
        {
            title: "Read",
            lang: "rust",
            text: "Your program borrows it in place. Passing the authority you expect is the check.",
            code: `let buf = NanoBuffer::from_account_view(account, &MY_AUTHORITY)?;
let data = buf.data();`,
        },
        { title: "Close", lang: "ts", text: "The deposit goes back to the authority.", code: `await send(buf.close());` },
    ],
    sigma: [
        {
            title: "Deploy, once",
            lang: "ts",
            text: "The writer's address is compiled into the program; any wallet can deploy it. Or deploy it from this page.",
            code: `const d = await getSigmaBufferDeployment({ authority: writer, deployer: wallet, rent });
for (const ixs of d.transactions) await send(ixs);`,
        },
        {
            title: "Upload",
            lang: "ts",
            text: "Every chunk at once, resends what doesn't land, checks the sha256.",
            code: `const buf = await SigmaBuffer.create(data, { authority, programAddress });
await buf.upload({ send, read });`,
        },
        {
            title: "Read",
            lang: "rust",
            text: "Only your key can write, so checking your program owns it is the whole check.",
            code: `let buf = SigmaBuffer::from_account_view(account, &MY_SIGMABUFFER)?;
let data = buf.data();`,
        },
        { title: "Close", lang: "ts", text: "The deposit goes back to you.", code: `await send(buf.close());` },
    ],
};

export function HowItWorks({ variant }: { variant: Variant }) {
    return (
        <section className="section" id="how" aria-labelledby="how-title">
            <header className="rail">
                <h2 id="how-title">How it works</h2>
                <p className="lede">{variant === "nano" ? "Upload from your app, read from your program, close when you're done." : "Deploy once. Then upload from your app, read from your program, close when you're done."}</p>
                <p className="rail-note">
                    <code>send</code> and <code>read</code> are a few lines of Kit or web3.js. Every option and error is in the{" "}
                    <a className="link" href="/docs/">docs</a>.
                </p>
            </header>
            <ol className="how section-body">
                {STEPS[variant].map((s) => (
                    <li key={s.title}>
                        <div>
                            <h3><LangIcon lang={s.lang} size={16} /> {s.title}</h3>
                            <p>{s.text}</p>
                        </div>
                        <pre><code>{highlight(s.code)}</code></pre>
                    </li>
                ))}
            </ol>
        </section>
    );
}
