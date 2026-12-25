import { useEffect, useState } from "react";
import { NANOBUFFER_PROGRAM_ADDRESS } from "@sdk";
import { highlight } from "./Code";
import { Footer } from "./Footer";
import { metrics } from "./Metrics";
import { PixelIcon } from "./Pixel";

const REPO = "https://github.com/blueshift-gg/nanobuffer";

const SECTIONS = [
    { id: "start", title: "Start here" },
    { id: "choose", title: "Which program" },
    { id: "typescript", title: "TypeScript SDK" },
    { id: "rust", title: "Rust crates" },
    { id: "nanobuffer", title: "nanobuffer program" },
    { id: "sigmabuffer", title: "sigmabuffer program" },
    { id: "addresses", title: "Buffer addresses" },
    { id: "requirements", title: "Runtime requirements" },
    { id: "security", title: "Security" },
] as const;

function Code({ children, lang }: { children: string; lang?: string }) {
    const [copied, setCopied] = useState(false);
    const copy = () => {
        navigator.clipboard?.writeText(children);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };
    return (
        <div className="doc-code">
            <pre><code data-lang={lang}>{highlight(children)}</code></pre>
            <button type="button" className="doc-copy" onClick={copy} aria-label="Copy code">{copied ? "Copied" : "Copy"}</button>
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
    return active;
}

export function Docs() {
    const active = useActiveSection();
    const nano = metrics("nano");
    const sigma = metrics("sigma");
    return (
        <>
            <header className="bar">
                <a className="mark" href="/" aria-label="nanobuffer home">
                    <PixelIcon name="nano" size={18} />
                    nanobuffer
                </a>
                <div className="bar-right">
                    <a className="bar-link on" href="/docs/" aria-current="page">Docs</a>
                    <a className="bar-link" href={REPO} target="_blank" rel="noopener">GitHub</a>
                    <a className="btn btn-ink" href="/#try">Try it</a>
                </div>
            </header>

            <div className="docs">
                <nav className="docs-nav" aria-label="On this page">
                    <ul>
                        {SECTIONS.map((s) => (
                            <li key={s.id}><a href={`#${s.id}`} className={active === s.id ? "on" : ""} aria-current={active === s.id ? "location" : undefined}>{s.title}</a></li>
                        ))}
                    </ul>
                </nav>

                <main className="docs-body">
                    <h1>Docs</h1>
                    <p className="lede">
                        Permissionless and permissioned data buffers for Solana, for data too big for one transaction. Write it to a buffer account in parallel, have your program read it, then close
                        the buffer to get the deposit back.
                    </p>

                    <section id="start">
                        <h2>Start here</h2>
                        <p>Install the SDK in your app and the crate in your program:</p>
                        <Code>{`npm i @blueshift-gg/nanobuffer     # or @blueshift-gg/sigmabuffer
cargo add nanobuffer               # or sigmabuffer`}</Code>
                        <p>Upload from your app. <code>upload</code> creates the account, sends every write at once, resends whatever didn't land, and checks the sha256:</p>
                        <Code>{`import { NanoBuffer } from "@blueshift-gg/nanobuffer";

const buf = await NanoBuffer.create(data, { authority: signer, version: 1 });
await buf.upload({ send, read });
// pass buf.address to your program`}</Code>
                        <p>Read it in your program, zero-copy:</p>
                        <Code>{`let buf = NanoBuffer::from_account_view(account, &MY_AUTHORITY)?;
let data: &[u8] = buf.data();`}</Code>
                        <p>Close it when you're done. The deposit goes back to the authority:</p>
                        <Code>{`await send(buf.close());`}</Code>
                        <p><code>send</code> and <code>read</code> are yours, so the SDK works with any client. See <a className="link" href="#send-read">send and read</a>.</p>
                    </section>

                    <section id="choose">
                        <h2>Which program</h2>
                        <p>Both store the same kind of buffer. nanobuffer is permissionless: any wallet can make buffers, and each buffer can only be written by the wallet that made it. sigmabuffer is permissioned: your key is compiled in, and nobody else can write at all.</p>
                        <Table
                            head={["", "nanobuffer", "sigmabuffer"]}
                            rows={[
                                ["Access", "Permissionless: any wallet, each owning its buffers", "Permissioned: only your key"],
                                ["Program", <>One shared program at <code>{NANOBUFFER_PROGRAM_ADDRESS}</code></>, "Your own deployment, with your key compiled in"],
                                ["Buffer data", <><code>[authority: 32][your data]</code></>, <><code>[your data]</code></>],
                                ["Your program checks", "The stored authority", "That your program owns the account"],
                                ["Instructions", "Write, Assign, Close", "Write, Close"],
                                ["Program size", `${nano.bytes} bytes`, `${sigma.bytes} bytes`],
                                ["Per write", nano.units, sigma.units],
                            ]}
                        />
                        <p>
                            Use <strong>nanobuffer</strong> when many wallets write buffers, or when you don't want to deploy anything. Use <strong>sigmabuffer</strong> when
                            one key, like your backend, writes everything and you want the data to start at byte 0 with only an owner check.
                        </p>
                    </section>

                    <section id="typescript">
                        <h2>TypeScript SDK</h2>
                        <p>
                            <code>@blueshift-gg/nanobuffer</code> and <code>@blueshift-gg/sigmabuffer</code> are built on <code>@solana/codecs</code>. Every builder returns a Kit{" "}
                            <code>Instruction</code>, which <code>@solana/kit</code> and <code>@solana/web3.js</code> v3 both accept as-is.
                        </p>

                        <h3>Create and upload</h3>
                        <Code>{`const buf = await NanoBuffer.create(data, { authority: signer, version: 1 });
const buf = await SigmaBuffer.create(data, { authority: signer, programAddress });

await buf.upload({ send, read });`}</Code>
                        <Table
                            head={["create option", "Meaning"]}
                            rows={[
                                [<code>authority</code>, "The signer that owns the buffer, and pays unless you set payer."],
                                [<code>programAddress</code>, "sigmabuffer: your deployment. nanobuffer: defaults to the shared program."],
                                [<code>version</code>, <><code>"legacy"</code>, <code>0</code>, or <code>1</code> (4096-byte transactions). Writes are sized to fill each transaction to the byte.</>],
                                [<code>seed</code>, <>The <code>createWithSeed</code> seed. Random by default; <code>buf.seed</code> returns it.</>],
                                [<code>payer</code>, "Pays fees and the deposit, if not the authority."],
                                [<code>microLamportsPerComputeUnit</code>, "Priority fee."],
                            ]}
                        />
                        <Table
                            head={["upload option", "Meaning"]}
                            rows={[
                                [<code>send</code>, <>Signs and sends one transaction. See <a className="link" href="#send-read">send and read</a>.</>],
                                [<code>read</code>, "Returns an account's data, or null."],
                                [<code>rent</code>, <>A function from size to the deposit. Defaults to <code>rentExemption(size)</code>; use your RPC's <code>getMinimumBalanceForRentExemption</code> to be exact.</>],
                                [<code>rounds</code>, "How many times to resend missing writes. Default 5."],
                                [<code>concurrency</code>, "The most transactions in flight at once."],
                                [<code>onProgress</code>, <>Called with <code>(missing, total)</code>.</>],
                            ]}
                        />

                        <h3 id="send-read">send and read</h3>
                        <p>
                            <code>send(plan)</code> signs and sends one transaction and resolves once it lands; failures are fine, because missing writes are sent again.{" "}
                            <code>read(address)</code> returns the account's data, or <code>null</code>. With Kit:
                        </p>
                        <Code>{`const send = async (plan) => {
    const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
    const message = pipe(
        createTransactionMessage({ version: 1 }),
        (m) => setTransactionMessageFeePayerSigner(signer, m),
        (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
        (m) => (plan.config ? setTransactionMessageConfig(plan.config, m) : m),
        (m) => appendTransactionMessageInstructions(plan.instructions, m),
    );
    await sendAndConfirm(await signTransactionMessageWithSigners(message), { commitment: "confirmed" });
};
const read = async (address) => {
    const account = await fetchEncodedAccount(rpc, address, { commitment: "confirmed" });
    return account.exists ? account.data : null;
};`}</Code>
                        <p>
                            Each plan also carries exact compute-unit and loaded-account-data limits: as Compute Budget instructions for legacy and v0, or in{" "}
                            <code>plan.config</code> for v1.
                        </p>

                        <h3>Doing it yourself</h3>
                        <p>To control signing, use the pieces <code>upload</code> is built from:</p>
                        <Table
                            head={["Method", "Returns"]}
                            rows={[
                                [<code>createAccount(lamports)</code>, "Creates the account with the first chunk written (in nanobuffer, that write claims it)."],
                                [<code>writes()</code>, "One Write per remaining chunk, to send in parallel."],
                                [<code>pendingWrites(accountData)</code>, "Writes for whatever hasn't landed yet."],
                                [<code>verify(accountData)</code>, <><code>{"{ ok, expected, actual }"}</code>: whether the account's sha256 matches your data.</>],
                                [<code>assign(newAuthority)</code>, "nanobuffer only: hands the buffer to another key."],
                                [<code>close()</code>, "Closes the buffer; the deposit goes to the authority."],
                            ]}
                        />

                        <h3>Deploying a sigmabuffer</h3>
                        <p>
                            <code>getSigmaBufferProgram(authority)</code> returns the program with your key compiled in, with no toolchain needed.{" "}
                            <code>getSigmaBufferDeployment</code> plans the deploy as a single transaction that only <code>deployer</code> signs.
                        </p>
                        <ul>
                            <li><code>authority</code> is the program's only writer. It's just an address and never signs the deploy, so it can be a key on a server.</li>
                            <li><code>deployer</code> signs and pays, and keeps the upgrade authority so it can close the program later and recover its deposit. Pass <code>upgradeAuthority</code> to hand that to another address, or <code>immutable: true</code> to drop it for good.</li>
                        </ul>
                        <p>
                            The program lives at an address derived from <code>deployer</code> and <code>programSeed</code> (random by default); pass a <code>program</code> keypair to use its address instead.{" "}
                            <code>getSigmaBufferAuthority(bytes)</code> reads the writer back out of a deployed program.
                        </p>
                        <Code>{`const d = await getSigmaBufferDeployment({ authority: writerAddress, deployer: wallet, rent });
for (const instructions of d.transactions) await send(instructions); // in order`}</Code>
                        <p>Or deploy it from the <a className="link" href="/?program=sigmabuffer#try">homepage</a> with your wallet, choosing any address as the writer.</p>
                    </section>

                    <section id="rust">
                        <h2>Rust crates</h2>
                        <p><code>nanobuffer</code> and <code>sigmabuffer</code> are <code>no_std</code> crates for pinocchio programs. They are zero-copy and never allocate.</p>

                        <h3>Read</h3>
                        <Code>{`use nanobuffer::NanoBuffer;

let buf = NanoBuffer::from_account_view(account, &MY_AUTHORITY)?;
let data = buf.data();          // your bytes
let who = buf.authority();      // the stored authority`}</Code>
                        <p>
                            <code>from_account_view</code> checks that nanobuffer owns the account and that its authority is the one you pass. Anyone can create a nanobuffer
                            buffer, so the authority is what makes it yours.
                        </p>
                        <Code>{`use sigmabuffer::SigmaBuffer;

let buf = SigmaBuffer::from_account_view(account, &MY_SIGMABUFFER)?;
let data = buf.data();`}</Code>
                        <p>For sigmabuffer the owner check is the whole check, because only your key can write.</p>
                        <p>
                            <code>from_account_view_unchecked</code> is <code>unsafe</code> and skips every check, borrow tracking included. Use it only when you've already
                            checked the account.
                        </p>

                        <h3>Write, assign and close by CPI</h3>
                        <p>
                            Write data ends in a 4-byte tag, so <code>write</code> takes your bytes followed by 4 spare bytes and fills the tag in place.{" "}
                            <code>write_raw</code> takes data that already ends in its tag, such as a slice of your own instruction data, with no copy.
                        </p>
                        <Code>{`NanoBuffer::write(buffer, authority, 0, &mut *b"g\\0\\0\\0\\0")?; // claims a fresh buffer
NanoBuffer::write(buffer, authority, 1, &mut *b"m\\0\\0\\0\\0")?;
NanoBuffer::assign(buffer, authority, new_authority)?;
NanoBuffer::close(buffer, authority)?;                  // drop any borrow of the buffer first

SigmaBuffer::close(buffer, &MY_SIGMABUFFER, authority)?;`}</Code>
                        <p>Complete example programs are in <a className="link" href={`${REPO}/tree/main/examples`} target="_blank" rel="noopener">examples/</a>.</p>
                    </section>

                    <section id="nanobuffer">
                        <h2><PixelIcon name="nano" size={18} /> nanobuffer program</h2>
                        <p>Deployed at <code>{NANOBUFFER_PROGRAM_ADDRESS}</code>. Each buffer stores its authority in its first 32 bytes.</p>
                        <h3>Accounts</h3>
                        <Table head={["#", "Account", "Flags"]} rows={[["0", "buffer", "writable"], ["1", "authority", "writable, signer"], ["2", "new authority", "Assign only"]]} />
                        <h3>Instructions</h3>
                        <p>Told apart by the length of their data. Only Write carries a tag: a little-endian u32 in its last 4 bytes.</p>
                        <Table
                            head={["Instruction", "Data", "Does"]}
                            rows={[
                                ["Write", <code>[bytes][tag: u32]</code>, <>Writes <code>bytes</code> at account offset <code>tag</code>, which is your data's offset + 32. Must fit inside the account.</>],
                                ["Assign", "1 to 3 bytes, any values", "Makes account 2 the authority. The zero key is refused."],
                                ["Close", "empty", "Sends all lamports to the authority; the runtime deletes the account."],
                            ]}
                        />
                        <p>
                            There is no Initialize. A new buffer is all zeroes and nobody can sign as the zero key, so the first Write claims it for its signer. Create the
                            buffer and send its first Write in the same transaction, as the SDK does.
                        </p>
                        <h3>Errors</h3>
                        <Table
                            head={["Code", "Meaning"]}
                            rows={[
                                ["1", "The authority isn't a writable signer"],
                                ["2", "The signer isn't the buffer's authority"],
                                ["3", "Assign: no new authority account"],
                                ["4", "The write is outside the buffer's data"],
                                ["5", "Assign: the new authority is the zero key"],
                            ]}
                        />
                        <h3>Compute units</h3>
                        <Table head={["Instruction", "CU"]} rows={[["Write, 1 KB", "41"], ["Write, 4 KB", "47"], ["First Write, which claims (1 KB)", "49"], ["Assign", "40"], ["Close", "29"]]} />
                    </section>

                    <section id="sigmabuffer">
                        <h2><PixelIcon name="sigma" size={18} /> sigmabuffer program</h2>
                        <p>Your own copy, with one authority compiled in. Its buffers hold nothing but your data.</p>
                        <h3>Deploy</h3>
                        <p>From the <a className="link" href="/?program=sigmabuffer#try">homepage</a>, from the <a className="link" href="#typescript">SDK</a>, or with the CLI:</p>
                        <Code>{`yarn build:sigma <PUBKEY or keypair.json>   # -> deploy/sigmabuffer-<PUBKEY>.so
solana program deploy deploy/sigmabuffer-<PUBKEY>.so`}</Code>
                        <h3>Accounts</h3>
                        <Table head={["#", "Account", "Flags"]} rows={[["0", "buffer", "writable, owned by your program (create it with the System Program)"], ["1", "authority", "writable, signer: the compiled-in key"]]} />
                        <h3>Instructions</h3>
                        <Table
                            head={["Instruction", "Data", "Does", "CU"]}
                            rows={[
                                ["Write", <code>[bytes][offset: u32]</code>, <>Writes <code>bytes</code> at <code>offset</code>. Must fit inside the account.</>, "40 for 1 KB, 46 for 4 KB"],
                                ["Close", "under 4 bytes", "Sends all lamports to the authority.", "28"],
                            ]}
                        />
                        <p>There is one error, <code>Custom(1)</code>: not the authority, not a writable signer, or a write past the end.</p>
                    </section>

                    <section id="addresses">
                        <h2>Buffer addresses</h2>
                        <p>
                            By default a buffer lives at a <code>createWithSeed</code> address, derived from the authority, a seed and the program, so there's no buffer
                            keypair to sign or keep. Keep <code>buf.seed</code> to find the same buffer again. To use a keypair instead, pass it as <code>buffer</code>.
                        </p>
                    </section>

                    <section id="requirements">
                        <h2>Runtime requirements</h2>
                        <p>Both programs are SBPFv3 and need two features that are active on mainnet. Enable them on any local validator too.</p>
                        <ul>
                            <li><a className="link" href="https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0321-vm-r2-instruction-data-pointer.md" target="_blank" rel="noopener">SIMD-0321</a>: <code>r2</code> points at the instruction data.</li>
                            <li><a className="link" href="https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0449-direct-account-pointers-in-program-input.md" target="_blank" rel="noopener">SIMD-0449</a>: account pointers follow the program id.</li>
                        </ul>
                    </section>

                    <section id="security">
                        <h2>Security</h2>
                        <ul>
                            <li>Create a nanobuffer buffer and send its first Write in one transaction. In between, anyone could claim it.</li>
                            <li>In your program, always pass the authority you expect (nanobuffer) or your program id (sigmabuffer) to <code>from_account_view</code>.</li>
                            <li>Both programs are hand-written sBPF assembly, fuzzed against reference models and mutation-tested. Read the <a className="link" href={`${REPO}/blob/main/AUDIT.md`} target="_blank" rel="noopener">audit notes</a>.</li>
                        </ul>
                    </section>
                </main>
            </div>

            <Footer />
        </>
    );
}
