import { Header, useVariant } from "./Header";
import { useEffect, useState } from "react";
import { NANOBUFFER_PROGRAM_ADDRESS } from "@blueshift-gg/nanobuffer";
import { highlight } from "./Code";
import { LangIcon } from "./LangIcon";
import { Footer } from "./Footer";
import { metrics } from "./Metrics";
import { PixelIcon } from "./Pixel";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

const GROUPS = [
    { title: "Get started", sections: [
        { id: "start", title: "Quickstart", text: "Install, write from your client, read in your program." },
        { id: "choose", title: "Which program", text: "nanobuffer or sigmabuffer, by who may write." },
    ] },
    { title: "SDK", sections: [
        { id: "typescript", title: "In your client", text: "Every call, what it returns, and how a failed run resumes." },
        { id: "rust", title: "In your program", text: "Read the data in one line. Write or close by CPI." },
        { id: "deploy", title: "Your own sigmabuffer", text: "One transaction deploys a copy with your key compiled in." },
    ] },
    { title: "Reference", sections: [
        { id: "nanobuffer", title: "nanobuffer program", text: "Accounts, instructions, compute units and errors." },
        { id: "sigmabuffer", title: "sigmabuffer program", text: "The two instructions of your own copy." },
        { id: "security", title: "Security", text: "What the authority proves, and how the programs were tested." },
    ] },
];
const SECTIONS = GROUPS.flatMap((g) => g.sections);
const LANGS = { ts: "TypeScript", rust: "Rust", sh: "Terminal" } as const;

function Code({ children, lang = "sh" }: { children: string; lang?: keyof typeof LANGS }) {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard?.writeText(children);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };
    return (
        <div className="code-win doc-code">
            <div className="code-head">
                {lang !== "sh" && <LangIcon lang={lang} size={14} />} {LANGS[lang]}
                <button type="button" className="doc-copy" onClick={copy} aria-label="Copy code">{copied ? "Copied" : "Copy"}</button>
            </div>
            <pre><code data-lang={lang}>{highlight(children)}</code></pre>
        </div>
    );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
    return (
        <div className="doc-table">
            <table>
                <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
            </table>
        </div>
    );
}

/** Highlights the section being read in the side navigation. */
function useActiveSection() {
    const [active, setActive] = useState<string>(SECTIONS[0].id);
    const [headings, setHeadings] = useState<{ id: string; text: string }[]>([]);
    // The right-hand list: the subsections of the section being read.
    useEffect(() => {
        setHeadings([...document.querySelectorAll<HTMLElement>(`#${active} h3`)].map((h, i) => {
            h.id ||= `${active}-${i + 1}`;
            return { id: h.id, text: h.textContent ?? "" };
        }));
    }, [active]);
    useEffect(() => {
        const io = new IntersectionObserver(
            (entries) => {
                const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
                if (seen[0]) setActive(seen[0].target.id);
            },
            { rootMargin: "0px 0px -70% 0px" },
        );
        SECTIONS.forEach((s) => { const el = document.getElementById(s.id); if (el) io.observe(el); });
        return () => io.disconnect();
    }, []);
    return { active, headings };
}

export function Docs() {
    const { active, headings } = useActiveSection();
    const [variant] = useVariant();
    const nano = metrics("nano");
    const sigma = metrics("sigma");
    return (
        <>
            <Header variant={variant} current="docs" />

            <div className="docs">
                <nav className="docs-nav" aria-label="Docs">
                    <div className="docs-side">
                        {GROUPS.map((g) => (
                            <ul key={g.title}>
                                <li className="docs-group">{g.title}</li>
                                {g.sections.map((s) => (
                                    <li key={s.id}><a href={`#${s.id}`} className={active === s.id ? "on" : ""} aria-current={active === s.id ? "location" : undefined}>{s.title}</a></li>
                                ))}
                            </ul>
                        ))}
                    </div>
                </nav>

                <main className="docs-body">
                    <h1>Docs</h1>
                    <p className="lede">
                        Write your Solana program as if transactions had no size limit. A transaction carries about 1 KB of instruction data (4 KB with version 1); an account holds up to 10 MB.
                        nanobuffer turns an account into an input.
                    </p>

                    <div className="doc-cards">
                        {SECTIONS.filter((s) => ["start", "choose", "typescript", "rust"].includes(s.id)).map((s) => (
                            <a key={s.id} href={`#${s.id}`}><b>{s.title}</b><span>{s.text}</span></a>
                        ))}
                    </div>

                    <section id="start">
                        <h2>Quickstart</h2>
                        <h3>1. Install</h3>
                        <Code>{`npm i @blueshift-gg/nanobuffer @solana/kit    # your client
cargo add nanobuffer                          # your program

# or, for your own sigmabuffer
npm i @blueshift-gg/sigmabuffer @solana/kit
cargo add sigmabuffer`}</Code>
                        <h3>2. Write from your client</h3>
                        <p>
                            If the proof fits the transaction, it travels inline. If not, it is written to a buffer
                            account first, and your instruction and the buffer's close go in one transaction, so the deposit comes back.
                        </p>
                        <Code lang="ts">{`const nano = new NanoBuffer({ rpc });

await nano
    .write(proof, (data) => [
        { programAddress: VERIFIER, accounts: data.accounts, data: Uint8Array.from([...hash, ...data.bytes]) },
    ])
    .send([signer]);`}</Code>
                        <h3>3. Read in your program</h3>
                        <p>One line, whether the data came inline or in a buffer:</p>
                        <Code lang="rust">{`let proof = Data::from_instruction(inline, accounts)?;`}</Code>
                        <h3>4. Or keep it open</h3>
                        <p>
                            Without a callback the buffer stays open. With a <code>seed</code> it is one account at a fixed
                            address, and writing again sends only the chunks that changed. In your own sigmabuffer, only your key can write it.
                        </p>
                        <Code lang="ts">{`const buffer = await sigma.write(table, { seed: "table" }).send([signer]);`}</Code>
                        <Code lang="rust">{`let table = SigmaBuffer::from_account_view(buffer, &MY_SIGMABUFFER)?;`}</Code>
                        <h3>When you don't need it</h3>
                        <ul>
                            <li>You are deploying a program: the loader has its own buffers.</li>
                            <li>You publish a small value and the latest write must win, like a price: use <a className="link" href="https://github.com/blueshift-gg/doppler" target="_blank" rel="noopener">doppler</a>. Nothing here orders writes.</li>
                            <li>Your data always fits a transaction: plain instruction data is enough.</li>
                        </ul>
                    </section>

                    <section id="choose">
                        <h2>Which program</h2>
                        <Table
                            head={["", "nanobuffer", "sigmabuffer"]}
                            rows={[
                                ["Program", <>One shared program at <code>{NANOBUFFER_PROGRAM_ADDRESS}</code></>, "Your own deployment, with your key compiled in"],
                                ["Who can write an account", "Its authority, stored in its first 32 bytes", "Only your key"],
                                ["The authority can change", "Yes: Assign hands the account to any key", "Never"],
                                ["Account data", <><code>[authority: 32][your data]</code></>, <><code>[your data]</code></>],
                                ["Instructions", "Write, Assign, Close", "Write, Close"],
                                ["Program size", `${nano.bytes} bytes`, `${sigma.bytes} bytes`],
                                ["Per write", nano.units, sigma.units],
                            ]}
                        />
                        <p>
                            Use <strong>nanobuffer</strong> for data your program verifies itself: any wallet can make a buffer and nothing needs deploying. Use{" "}
                            <strong>sigmabuffer</strong> for data a program trusts because of who published it.
                        </p>
                    </section>

                    <section id="typescript">
                        <h2>In your client</h2>
                        <dl className="doc-api">
                            {[
                                ["nano.write(data, (data) => instructions)", "Runs your instructions with the data: inline if it fits, through a buffer if not. Resolves to your transaction's signature."],
                                ["nano.write(data, { seed })", "Writes a buffer that stays open, at a fixed address. Resolves to the buffer."],
                                ["nano.close(buffer)", "Closes a buffer and returns its deposit."],
                                ["nano.assign(buffer, newAuthority)", "Hands a buffer to another key."],
                                ["nano.read(address)", "The data, or null. Sends nothing."],
                                ["nano.list(authority)", "Open buffers and their deposits. Sends nothing."],
                            ].map(([call, does]) => (
                                <div key={call}><dt><code>{call}</code></dt><dd>{does}</dd></div>
                            ))}
                        </dl>
                        <p>
                            End a write or a close with <code>.send([signer])</code>. To send it yourself, take <code>.transactions([signer])</code>, ready to sign, or{" "}
                            <code>.instructions([signer])</code>: one array per transaction, already cut to fill it. An assign is a single one:{" "}
                            <code>.transaction([signer])</code> or <code>.instruction([signer])</code>.
                        </p>
                        <h3>Options</h3>
                        <Table
                            head={["Option", "Default", "What it does"]}
                            rows={[
                                [<code>rpc</code>, "", "Your Solana RPC, from @solana/kit."],
                                [<code>version</code>, <code>1</code>, <>Transaction version. Use <code>0</code> for wallets that can't sign version 1.</>],
                                [<code>concurrency</code>, <code>10</code>, "Transactions in flight at once."],
                                [<code>transport</code>, "", <>In place of <code>rpc</code>, for web3.js or any other sender: <a className="link" href={`${REPO}/blob/master/examples/ts/web3js.ts`} target="_blank" rel="noopener">web3js.ts</a>.</>],
                            ]}
                        />
                        <p>
                            Sending the transactions yourself: <a className="link" href={`${REPO}/blob/master/examples/ts/plan.ts`} target="_blank" rel="noopener">plan.ts</a>.
                        </p>
                        <h3>If it fails, run the same call again</h3>
                        <p>
                            <code>send</code> reads the buffer and sends only what is missing, so a retry and a resume after a crash are the same call. If your own instructions
                            fail, the buffer is closed and the deposit comes back. A <code>BufferError</code> carries <code>reason</code>, <code>address</code>, <code>seed</code>,{" "}
                            <code>deposit</code> and <code>cause</code>. To get back deposits a killed process left behind:
                        </p>
                        <Code lang="ts">{`const open = await nano.list(signer.address);
await nano.close(...open.map((b) => b.address)).send([signer]);`}</Code>
                        <p>
                            A buffer that stays open is not atomic across transactions: a reader can see an update half done, and a late write overwrites a newer one.
                        </p>
                    </section>

                    <section id="rust">
                        <h2>In your program</h2>
                        <Code lang="rust">{`let proof = Data::from_instruction(inline, accounts)?;      // inline, or [buffer] after your own accounts
let buffer = NanoBuffer::from_account_view(buffer)?;        // owner check; data(), authority()
let proof = buffer.frozen(holder.address())?;               // the authority is your PDA: nobody else can change it
let table = SigmaBuffer::from_account_view(buffer, &MY_SIGMABUFFER)?;   // sigmabuffer crate`}</Code>
                        <p>
                            CPI: <code>NanoBuffer::write</code>, <code>close</code>, <code>assign</code> and <code>SigmaBuffer::write</code>, <code>close</code>, each with a{" "}
                            <code>_signed</code> twin. Without pinocchio: <code>nanobuffer::parse(owner, &amp;bytes)?</code>. <code>SigmaBuffer</code> is in its own crate,{" "}
                            <code>cargo add sigmabuffer</code>.
                        </p>
                    </section>

                    <section id="deploy">
                        <h2>Your own sigmabuffer</h2>
                        <p>One transaction deploys a copy with your key compiled in. No toolchain is needed. Or deploy it from the <a className="link" href="/create/?program=sigmabuffer">homepage</a>.</p>
                        <Code>{`npm i @blueshift-gg/sigmabuffer @solana/kit`}</Code>
                        <Code lang="ts">{`const sigma = await SigmaBuffer.deploy({ authority: signer.address }, { rpc }).send([signer]);
const again = new SigmaBuffer(sigma.program, { rpc });`}</Code>
                        <p>
                            <code>authority</code> is the only key that can ever write or close its buffers. The deployer pays the deposit and keeps the upgrade authority unless
                            you pass <code>upgradeAuthority</code> or <code>immutable: true</code>.
                        </p>
                        <p>
                            A <code>SigmaBuffer</code> client has the same calls as <code>NanoBuffer</code>: <code>write</code>, <code>close</code>, <code>read</code> and{" "}
                            <code>list</code>, but no <code>assign</code>, since only the compiled-in key can ever write.
                        </p>
                    </section>

                    <section id="nanobuffer">
                        <h2><PixelIcon name="nano" size={18} /> nanobuffer program</h2>
                        <p>
                            Deployed at <code>{NANOBUFFER_PROGRAM_ADDRESS}</code>. Accounts: <code>buffer</code> (writable), <code>authority</code> (writable signer),{" "}
                            <code>new authority</code> (Assign only). Instructions are told apart by the length of their data.
                        </p>
                        <Table
                            head={["Instruction", "Data", "Does", "CU"]}
                            rows={[
                                ["Write", <code>[bytes][tag: u32]</code>, <><code>tag</code> is the absolute offset in the account, your data's offset + 32.</>, "41 for 1 KB, 47 for 4 KB"],
                                ["Assign", "1 to 3 bytes", "Makes account 2 the authority. The zero key is refused.", "40"],
                                ["Close", "empty", "Sends all lamports to the authority.", "29"],
                            ]}
                        />
                        <p>There is no Initialize: the first Write to a zeroed buffer claims it for its signer. Create the buffer and send its first Write in one transaction, as the SDK does.</p>
                        <Table
                            head={["Error", "Meaning"]}
                            rows={[
                                ["1", "The authority isn't a writable signer"],
                                ["2", "The signer isn't the buffer's authority"],
                                ["3", "Assign: no new authority account"],
                                ["4", "The write is outside the buffer's data"],
                                ["5", "Assign: the new authority is the zero key"],
                            ]}
                        />
                    </section>

                    <section id="sigmabuffer">
                        <h2><PixelIcon name="sigma" size={18} /> sigmabuffer program</h2>
                        <p>
                            Your own copy, with one authority compiled in. Accounts: <code>buffer</code> (writable, owned by your program), <code>authority</code> (writable
                            signer, the compiled-in key). The account holds only your data.
                        </p>
                        <Table
                            head={["Instruction", "Data", "Does", "CU"]}
                            rows={[
                                ["Write", <code>[bytes][offset: u32]</code>, <>Writes <code>bytes</code> at <code>offset</code>.</>, "40 for 1 KB, 46 for 4 KB"],
                                ["Close", "empty", "Sends all lamports to the authority.", "28"],
                            ]}
                        />
                        <p>There is one error, <code>Custom(1)</code>: not the authority, not a writable signer, or a write past the end.</p>
                    </section>

                    <section id="security">
                        <h2>Security</h2>
                        <ul>
                            <li>A nanobuffer's authority says who can change it, not who wrote it. Verify the bytes in your program, or use a sigmabuffer when it matters who published them.</li>
                            <li>
                                Both programs are hand-written sBPF assembly, fuzzed against reference models and mutation-tested. They need{" "}
                                <a className="link" href="https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0321-vm-r2-instruction-data-pointer.md" target="_blank" rel="noopener">SIMD-0321</a> and{" "}
                                <a className="link" href="https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0449-direct-account-pointers-in-program-input.md" target="_blank" rel="noopener">SIMD-0449</a>, on a local validator too. Read the{" "}
                                <a className="link" href={`${REPO}/blob/master/AUDIT.md`} target="_blank" rel="noopener">audit notes</a>.
                            </li>
                        </ul>
                    </section>
                </main>

                <aside className="docs-toc" aria-label="On this page">
                    <div>
                        <p>On this page</p>
                        <a href={`#${active}`} className="on">{SECTIONS.find((s) => s.id === active)?.title}</a>
                        {headings.map((h) => <a key={h.id} href={`#${h.id}`} className="sub">{h.text}</a>)}
                    </div>
                </aside>
            </div>

            <Footer />
        </>
    );
}
