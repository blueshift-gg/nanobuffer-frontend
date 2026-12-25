import { Header, useVariant } from "./Header";
import type { Variant } from "./Code";
import { PermissionSwitch } from "./Permission";
import { useEffect, useState } from "react";
import { NANOBUFFER_PROGRAM_ADDRESS } from "@blueshift-gg/nanobuffer";
import { highlight } from "./Code";
import { LangIcon } from "./LangIcon";
import { Footer } from "./Footer";
import { metrics } from "./Metrics";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

type Section = { id: string; title: string; text: string };
type Group = { title: string; sections: Section[] };

const GROUPS: Record<Variant, Group[]> = {
    nano: [
        { title: "Get started", sections: [
            { id: "start", title: "Quickstart", text: "Install, write from your client, read in your program." },
        ] },
        { title: "SDK", sections: [
            { id: "typescript", title: "In your client", text: "Every call, what it returns, and how a failed run resumes." },
            { id: "rust", title: "In your program", text: "Read the data in one line. Write, close or assign by CPI." },
        ] },
        { title: "Reference", sections: [
            { id: "program", title: "nanobuffer program", text: "Accounts, instructions, compute units and errors." },
            { id: "security", title: "Security", text: "What the authority proves, and how the program was tested." },
        ] },
    ],
    sigma: [
        { title: "Get started", sections: [
            { id: "start", title: "Quickstart", text: "Deploy your copy, publish to it, read it in your program." },
        ] },
        { title: "SDK", sections: [
            { id: "deploy", title: "Deploy", text: "One transaction, your key compiled in, no toolchain." },
            { id: "typescript", title: "In your client", text: "Every call, what it returns, and how a failed run resumes." },
            { id: "rust", title: "In your program", text: "The owner check is the whole check. Write or close by CPI." },
        ] },
        { title: "Reference", sections: [
            { id: "program", title: "sigmabuffer program", text: "The two instructions of your own copy." },
            { id: "security", title: "Security", text: "What the compiled-in key proves, and how the program was tested." },
        ] },
    ],
};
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
function useActiveSection(sections: Section[]) {
    const ids = sections.map((s) => s.id).join(" ");
    const [active, setActive] = useState<string>(sections[0].id);
    const [headings, setHeadings] = useState<{ id: string; text: string }[]>([]);
    // Switching program starts the reader at the top of the new docs.
    useEffect(() => setActive(ids.split(" ")[0]!), [ids]);
    // The right-hand list: the subsections of the section being read.
    useEffect(() => {
        setHeadings([...document.querySelectorAll<HTMLElement>(`#${active} h3`)].map((h, i) => {
            h.id ||= `${active}-${i + 1}`;
            return { id: h.id, text: h.textContent ?? "" };
        }));
    }, [active, ids]);
    useEffect(() => {
        const io = new IntersectionObserver(
            (entries) => {
                const seen = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
                if (seen[0]) setActive(seen[0].target.id);
            },
            { rootMargin: "0px 0px -70% 0px" },
        );
        ids.split(" ").forEach((id) => { const el = document.getElementById(id); if (el) io.observe(el); });
        return () => io.disconnect();
    }, [ids]);
    return { active, headings };
}

const link = (href: string, label: string) => <a className="link" href={href} target="_blank" rel="noopener">{label}</a>;

/** Client options, the same for both programs. */
function Options() {
    return (
        <>
            <h3>Options</h3>
            <Table
                head={["Option", "Default", "What it does"]}
                rows={[
                    [<code>rpc</code>, "", "Your Solana RPC, from @solana/kit."],
                    [<code>version</code>, <code>1</code>, <>Transaction version. Use <code>0</code> for wallets that can't sign version 1.</>],
                    [<code>concurrency</code>, <code>10</code>, "Transactions in flight at once."],
                    [<code>transport</code>, "", <>In place of <code>rpc</code>, for web3.js or any other sender: {link(`${REPO}/blob/master/examples/ts/web3js.ts`, "web3js.ts")}.</>],
                ]}
            />
            <p>Sending the transactions yourself: {link(`${REPO}/blob/master/examples/ts/plan.ts`, "plan.ts")}.</p>
        </>
    );
}

/** What a call returns and how to send it yourself, for a list of calls. */
function Calls({ calls }: { calls: [string, string][] }) {
    return (
        <dl className="doc-api">
            {calls.map(([call, does]) => <div key={call}><dt><code>{call}</code></dt><dd>{does}</dd></div>)}
        </dl>
    );
}

const SENDING = (
    <p>
        End a write or a close with <code>.send([signer])</code>. To send it yourself, take <code>.transactions([signer])</code>, ready to sign, or{" "}
        <code>.instructions([signer])</code>: one array per transaction, already cut to fill it.
    </p>
);

const RESUME = (
    <>
        <h3>If it fails, run the same call again</h3>
        <p>
            <code>send</code> reads the buffer and sends only what is missing, so a retry and a resume after a crash are the same call. If your own instructions
            fail, the buffer is closed and the deposit comes back. A <code>BufferError</code> carries <code>reason</code>, <code>address</code>, <code>seed</code>,{" "}
            <code>deposit</code> and <code>cause</code>.
        </p>
    </>
);

const NOT_ATOMIC = <p>A buffer that stays open is not atomic across transactions: a reader can see an update half done, and a late write overwrites a newer one.</p>;

const SIMDS = (
    <>
        It is hand-written sBPF assembly, fuzzed against a reference model and mutation-tested. It needs{" "}
        {link("https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0321-vm-r2-instruction-data-pointer.md", "SIMD-0321")} and{" "}
        {link("https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0449-direct-account-pointers-in-program-input.md", "SIMD-0449")}, on a local validator too. Read the{" "}
        {link(`${REPO}/blob/master/AUDIT.md`, "audit notes")}.
    </>
);

function NanoDocs() {
    const m = metrics("nano");
    return (
        <>
            <section id="start">
                <h2>Quickstart</h2>
                <h3>1. Install</h3>
                <Code>{`npm i @blueshift-gg/nanobuffer @solana/kit    # your client
cargo add nanobuffer                          # your program`}</Code>
                <h3>2. Write from your client</h3>
                <p>
                    If the proof fits the transaction, it travels inline. If not, it is written to a buffer account first, and your instruction and the buffer's close
                    go in one transaction, so the deposit comes back.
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
                    Without a callback the buffer stays open for programs to read. With a <code>seed</code> it is one account at a fixed address, and writing again
                    sends only the chunks that changed.
                </p>
                <Code lang="ts">{`const buffer = await nano.write(table, { seed: "table" }).send([signer]);`}</Code>
                <h3>When you don't need it</h3>
                <ul>
                    <li>You are deploying a program: the loader has its own buffers.</li>
                    <li>You publish a small value and the latest write must win, like a price: use {link("https://github.com/blueshift-gg/doppler", "doppler")}. Nothing here orders writes.</li>
                    <li>Your data always fits a transaction: plain instruction data is enough.</li>
                </ul>
            </section>

            <section id="typescript">
                <h2>In your client</h2>
                <Calls
                    calls={[
                        ["nano.write(data, (data) => instructions)", "Runs your instructions with the data: inline if it fits, through a buffer if not. Resolves to your transaction's signature."],
                        ["nano.write(data, { seed })", "Writes a buffer that stays open, at a fixed address. Resolves to the buffer."],
                        ["nano.close(buffer)", "Closes a buffer and returns its deposit."],
                        ["nano.assign(buffer, newAuthority)", "Hands a buffer to another key."],
                        ["nano.read(address)", "The data, or null. Sends nothing."],
                        ["nano.list(authority)", "Open buffers and their deposits. Sends nothing."],
                    ]}
                />
                {SENDING}
                <p>An assign is a single one: <code>.transaction([signer])</code> or <code>.instruction([signer])</code>.</p>
                <Options />
                {RESUME}
                <p>To get back deposits a killed process left behind:</p>
                <Code lang="ts">{`const open = await nano.list(signer.address);
await nano.close(...open.map((b) => b.address)).send([signer]);`}</Code>
                {NOT_ATOMIC}
            </section>

            <section id="rust">
                <h2>In your program</h2>
                <Code lang="rust">{`let proof = Data::from_instruction(inline, accounts)?;      // inline, or [buffer] after your own accounts
let buffer = NanoBuffer::from_account_view(buffer)?;        // owner check; data(), authority()
let proof = buffer.frozen(holder.address())?;               // the authority is your PDA: nobody else can change it`}</Code>
                <p>
                    CPI: <code>NanoBuffer::write</code>, <code>close</code> and <code>assign</code>, each with a <code>_signed</code> twin. Without pinocchio:{" "}
                    <code>nanobuffer::parse(owner, &amp;bytes)?</code>.
                </p>
            </section>

            <section id="program">
                <h2>nanobuffer program</h2>
                <p>
                    Deployed at <code>{NANOBUFFER_PROGRAM_ADDRESS}</code>, {m.bytes} bytes. Accounts: <code>buffer</code> (writable), <code>authority</code> (writable
                    signer), <code>new authority</code> (Assign only). A buffer is <code>[authority: 32][your data]</code>. Instructions are told apart by the length of
                    their data.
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
                <p>The program's Codama IDL is published on mainnet and devnet with the Program Metadata program: {link(`${REPO}/blob/master/idl/nanobuffer.json`, "idl/nanobuffer.json")}.</p>
            </section>

            <section id="security">
                <h2>Security</h2>
                <ul>
                    <li>A buffer's authority says who can change it now, not who wrote it: anyone can fill a buffer and assign it to any key. Verify the bytes in your program.</li>
                    <li>To check data over several transactions, have the writer assign the buffer to your program's PDA and read it with <code>frozen</code>: from then on only your program can change it.</li>
                    <li>{SIMDS}</li>
                </ul>
            </section>
        </>
    );
}

function SigmaDocs() {
    const m = metrics("sigma");
    return (
        <>
            <section id="start">
                <h2>Quickstart</h2>
                <h3>1. Install</h3>
                <Code>{`npm i @blueshift-gg/sigmabuffer @solana/kit   # your client
cargo add sigmabuffer                         # your program`}</Code>
                <h3>2. Deploy your copy</h3>
                <p>Once. Keep <code>sigma.program</code>: it is the address your program checks. Or deploy it from the <a className="link" href="/create/?program=sigmabuffer">create page</a>.</p>
                <Code lang="ts">{`const sigma = await SigmaBuffer.deploy({ authority: signer.address }, { rpc }).send([signer]);`}</Code>
                <h3>3. Publish</h3>
                <p>With a <code>seed</code> it is one account at a fixed address, and publishing again sends only the chunks that changed.</p>
                <Code lang="ts">{`const buffer = await sigma.write(table, { seed: "table" }).send([signer]);`}</Code>
                <h3>4. Read in your program</h3>
                <p>Only your key can write, so checking that your deployment owns the account is the whole check:</p>
                <Code lang="rust">{`let table = SigmaBuffer::from_account_view(buffer, &MY_SIGMABUFFER)?;`}</Code>
            </section>

            <section id="deploy">
                <h2>Deploy</h2>
                <p>One transaction deploys a copy with your key compiled in. No toolchain is needed: the SDK patches your key into a prebuilt program.</p>
                <Code lang="ts">{`const sigma = await SigmaBuffer.deploy({ authority: signer.address }, { rpc }).send([signer]);
const again = new SigmaBuffer(sigma.program, { rpc });`}</Code>
                <p>
                    <code>authority</code> is the only key that can ever write or close its buffers. It never signs the deploy, so it can be a key kept elsewhere. The
                    deployer pays <code>SIGMABUFFER_DEPOSIT</code> and keeps the upgrade authority, so it can close the program later and recover most of the deposit.
                </p>
                <Table
                    head={["Option", "What it does"]}
                    rows={[
                        [<code>upgradeAuthority</code>, "Hands the upgrade authority to this address in the same transaction."],
                        [<code>immutable: true</code>, "Drops the upgrade authority: the program can never change or be closed."],
                    ]}
                />
                <p>
                    <code>SigmaBuffer.bytecode(authority)</code> is the program for a key, and <code>SigmaBuffer.authority(programData)</code> reads the key back out of a
                    deployed program, or returns <code>null</code> if it isn't a sigmabuffer.
                </p>
            </section>

            <section id="typescript">
                <h2>In your client</h2>
                <Calls
                    calls={[
                        ["sigma.write(data, (data) => instructions)", "Runs your instructions with the data: inline if it fits, through a buffer if not. Resolves to your transaction's signature."],
                        ["sigma.write(data, { seed })", "Publishes a buffer that stays open, at a fixed address. Resolves to the buffer."],
                        ["sigma.close(buffer)", "Closes a buffer and returns its deposit."],
                        ["sigma.read(address)", "The data, or null. Sends nothing."],
                        ["sigma.list(authority)", "Your program's buffers and their deposits. Sends nothing."],
                    ]}
                />
                {SENDING}
                <p>There is no assign: only the compiled-in key can ever write.</p>
                <Options />
                {RESUME}
                {NOT_ATOMIC}
            </section>

            <section id="rust">
                <h2>In your program</h2>
                <Code lang="rust">{`let table = SigmaBuffer::from_account_view(buffer, &MY_SIGMABUFFER)?;`}</Code>
                <p>
                    <code>data()</code> is the whole account. CPI: <code>SigmaBuffer::write</code> and <code>close</code>, each with a <code>_signed</code> twin, taking
                    your deployment's address first.
                </p>
            </section>

            <section id="program">
                <h2>sigmabuffer program</h2>
                <p>
                    Your own copy, {m.bytes} bytes, with one authority compiled in. Accounts: <code>buffer</code> (writable, owned by your program), <code>authority</code>{" "}
                    (writable signer, the compiled-in key). The account holds only your data.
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
                    <li>Only the key compiled into your deployment can write or close its buffers, so an account your deployment owns holds what that key published.</li>
                    <li>Whoever holds the upgrade authority could replace the program. Pass <code>immutable: true</code>, or hand it to a key you trust, if that matters to your readers.</li>
                    <li>{SIMDS}</li>
                </ul>
            </section>
        </>
    );
}

const LEDE: Record<Variant, React.ReactNode> = {
    nano: <>Write your Solana program as if transactions had no size limit. A transaction carries about 1 KB of instruction data (4 KB with version 1); an account holds up to 10 MB. nanobuffer turns an account into an input.</>,
    sigma: <>Publish data of any size that a Solana program trusts because of who wrote it. Your own copy of the program, with your key compiled in: nobody else can write to it.</>,
};

export function Docs() {
    const [variant, setVariant] = useVariant();
    const groups = GROUPS[variant];
    const sections = groups.flatMap((g) => g.sections);
    const { active, headings } = useActiveSection(sections);
    const other = variant === "nano" ? "sigma" : "nano";
    return (
        <>
            <Header variant={variant} current="docs" />

            <div className={`docs page-${variant}`}>
                <nav className="docs-nav" aria-label="Docs">
                    <div className="docs-side">
                        {groups.map((g) => (
                            <ul key={g.title}>
                                <li className="docs-group">{g.title}</li>
                                {g.sections.map((s) => (
                                    <li key={s.id}><a href={`#${s.id}`} className={active === s.id ? "on" : ""} aria-current={active === s.id ? "location" : undefined}>{s.title}</a></li>
                                ))}
                            </ul>
                        ))}
                    </div>
                </nav>

                <main className="docs-body" key={variant}>
                    <PermissionSwitch variant={variant} onChange={setVariant} />
                    <h1>{variant}buffer docs</h1>
                    <p className="lede">{LEDE[variant]}</p>
                    <p className="doc-other">
                        {variant === "nano" ? "Need data only your key can write? " : "Data your program verifies itself, from anyone? "}
                        <button type="button" className="link" onClick={() => { setVariant(other); scrollTo(0, 0); }}>Read the {other}buffer docs</button>.
                    </p>

                    <div className="doc-cards">
                        {sections.slice(0, 4).map((s) => (
                            <a key={s.id} href={`#${s.id}`}><b>{s.title}</b><span>{s.text}</span></a>
                        ))}
                    </div>

                    {variant === "nano" ? <NanoDocs /> : <SigmaDocs />}
                </main>

                <aside className="docs-toc" aria-label="On this page">
                    <div>
                        <p>On this page</p>
                        <a href={`#${active}`} className="on">{sections.find((s) => s.id === active)?.title}</a>
                        {headings.map((h) => <a key={h.id} href={`#${h.id}`} className="sub">{h.text}</a>)}
                    </div>
                </aside>
            </div>

            <Footer />
        </>
    );
}
