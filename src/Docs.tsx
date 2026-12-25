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
    { id: "rust", title: "In your program" },
    { id: "typescript", title: "In your client" },
    { id: "recover", title: "When it goes wrong" },
    { id: "deploy", title: "Your own sigmabuffer" },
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
                        Write your Solana program as if transactions had no size limit. A transaction carries about 1 KB of instruction data (4 KB with version 1); an account holds up to 10 MB.
                        nanobuffer turns an account into an input.
                    </p>

                    <section id="start">
                        <h2>Start here</h2>
                        <Code>{`npm i @blueshift-gg/nanobuffer @solana/kit   # your client
cargo add nanobuffer                         # your program`}</Code>
                        <p>
                            <strong>An argument of any size.</strong> One call sends your instructions. If the argument fits the transaction, it travels inline. If not, it is uploaded to a
                            buffer account first, and your instructions and the buffer's close go in one transaction, so the deposit comes back.
                        </p>
                        <Code lang="ts">{`await sendWithArgument(client, proof, (argument) => [
    { programAddress: VERIFIER, accounts: argument.accounts, data: Uint8Array.from([...hash, ...argument.data]) },
]);`}</Code>
                        <p>Your program reads it with one line either way:</p>
                        <Code lang="rust">{`let proof = nanobuffer::argument(inline, accounts)?;`}</Code>
                        <p>
                            <strong>Data you publish for programs to read.</strong> One account at a fixed address that only you can write. The first call creates it; later calls send only
                            the chunks that changed.
                        </p>
                        <Code lang="ts">{`const buffer = await publish(client, "table", table);`}</Code>
                        <h3>When you don't need it</h3>
                        <ul>
                            <li>You are deploying a program: the loader has its own buffers.</li>
                            <li>You publish a small value and the latest write must win, like a price: use <a className="link" href="https://github.com/blueshift-gg/doppler" target="_blank" rel="noopener">doppler</a>. Nothing here orders writes.</li>
                            <li>Your argument always fits a transaction: plain instruction data is enough.</li>
                        </ul>
                    </section>

                    <section id="choose">
                        <h2>Which program</h2>
                        <Table
                            head={["", "nanobuffer", "sigmabuffer"]}
                            rows={[
                                ["Program", <>One shared program at <code>{NANOBUFFER_PROGRAM_ADDRESS}</code></>, "Your own deployment, with your key compiled in"],
                                ["Who can write an account", "Its authority, stored in its first 32 bytes", "Only your key"],
                                ["The authority can change", "Yes: Assign hands the account to any key, which needn't sign", "Never"],
                                ["Account data", <><code>[authority: 32][your data]</code></>, <><code>[your data]</code></>],
                                ["Instructions", "Write, Assign, Close", "Write, Close"],
                                ["Program size", `${nano.bytes} bytes`, `${sigma.bytes} bytes`],
                                ["Per write", nano.units, sigma.units],
                            ]}
                        />
                        <p>
                            Use <strong>nanobuffer</strong> for arguments: any wallet can make a buffer and nothing needs deploying. Use <strong>sigmabuffer</strong> for data a program
                            trusts because of who published it, when that key doesn't sign the transaction.
                        </p>
                    </section>

                    <section id="rust">
                        <h2>In your program</h2>
                        <p>
                            The <code>nanobuffer</code> crate is <code>no_std</code>, reads without copying and never allocates. <code>argument</code> takes the rest of your instruction
                            data and the accounts after your own. With no accounts, the argument is the inline bytes. With exactly <code>[buffer, authority]</code> and nothing inline, it
                            is the buffer's data, and the authority must have signed. Any other shape is an error, so nobody can supply both.
                        </p>
                        <h3>Reading a buffer that is not an argument</h3>
                        <p>
                            On nanobuffer, an account whose authority is your key is not proof that you wrote it: anyone can fill a buffer and assign it to you. So pick the read by why
                            your program trusts the bytes:
                        </p>
                        <Table
                            head={["Your program trusts the bytes because", "Read with"]}
                            rows={[
                                ["their authority signs this transaction", <code>nanobuffer::read(buffer, signer)</code>],
                                ["it verifies them itself, in this instruction", <code>nanobuffer::read_any(buffer)</code>],
                                ["it verifies them over several transactions", <code>nanobuffer::read_frozen(buffer, holder)</code>],
                                ["of who published them, a key that doesn't sign", <code>nanobuffer::sigma::read(buffer, &MY_SIGMABUFFER)</code>],
                            ]}
                        />
                        <h3>Several transactions</h3>
                        <p>
                            Between two of your transactions the authority can rewrite the buffer. To rule that out, the uploader assigns it to a PDA of your program, and your program
                            records the buffer's address at its first step:
                        </p>
                        <Code lang="rust">{`let proof = nanobuffer::read_frozen(buffer, holder.address())?;`}</Code>
                        <p>When done, your program hands the buffer back, so the uploader can close it for the deposit:</p>
                        <Code lang="rust">{`let seeds = [Seed::from(b"hold".as_slice()), Seed::from(bump)];
Assign { buffer, authority: holder, new_authority: uploader }.invoke_signed(&[Signer::from(&seeds)])`}</Code>
                        <h3>Anchor</h3>
                        <p><code>parse</code> takes the owner and the bytes, and returns the authority and the data. Compare the authority with a signer.</p>
                        <Code lang="rust">{`let bytes = buffer.try_borrow_data()?;
let (authority, proof) = nanobuffer::parse(buffer.owner, &bytes)?;
require_keys_eq!(authority, ctx.accounts.signer.key());`}</Code>
                        <h3>Writing from a program</h3>
                        <p>
                            <code>Write</code>, <code>Close</code> and <code>Assign</code> call nanobuffer by CPI, and <code>sigma::Write</code> and <code>sigma::Close</code> your own
                            deployment. Each has <code>invoke()</code> and <code>invoke_signed()</code>.
                        </p>
                        <Code lang="rust">{`Write { buffer, authority, offset, bytes }.invoke()`}</Code>
                        <p>Complete programs are in <a className="link" href={`${REPO}/tree/main/examples`} target="_blank" rel="noopener">examples/</a>.</p>
                    </section>

                    <section id="typescript">
                        <h2>In your client</h2>
                        <p><code>client</code> is a Kit client with a payer and an RPC:</p>
                        <Code lang="ts">{`const client = await createClient()
    .use(signerFromFile(process.env.SIGNER!))
    .use(solanaRpc({ rpcUrl: process.env.RPC_URL ?? "https://api.devnet.solana.com" }));`}</Code>
                        <p>There are three layers, and each is the one above with a step handed to you:</p>
                        <Table
                            head={["Layer", "Calls", "You do"]}
                            rows={[
                                ["One call", <><code>sendWithArgument</code>, <code>publish</code>, <code>closeBuffers</code></>, "nothing"],
                                ["Plan", <><code>planSend</code>, <code>planUpload</code></>, "sign and send the transactions"],
                                ["Instructions", <><code>getWriteInstruction</code>, <code>getCloseInstruction</code>, <code>getAssignInstruction</code></>, "build the transactions too"],
                            ]}
                        />
                        <h3>Options</h3>
                        <p><code>sendWithArgument</code> and <code>publish</code> take the same options:</p>
                        <Code lang="ts">{`await publish(client, "table", table, {
    version: 0, // 1232-byte transactions, for wallets that can't sign version 1
    computeUnitPrice: 1_000n, // priority fee, in micro-lamports per compute unit
    concurrency: 20, // transactions being sent at once
});`}</Code>
                        <p>
                            Also <code>authority</code> and <code>payer</code> (default: the client's payer), <code>program</code> (your sigmabuffer), <code>seed</code> and <code>onProgress</code>.{" "}
                            <code>version</code> defaults to <code>1</code>: about four times fewer transactions.
                        </p>
                        <h3>Publishing</h3>
                        <p>
                            <code>publish</code> resolves to <code>{"{ address, authority, program? }"}</code>, which is what the instruction builders take. The address depends only on the
                            authority, the name and the program. Only one transaction is atomic: an update of several chunks can be read half done, and a write that lands late overwrites
                            a newer one. You can patch bytes yourself:
                        </p>
                        <Code lang="ts">{`await client.sendTransaction([getWriteInstruction({ ...buffer, offset: 0, bytes: new Uint8Array([7]) })]);`}</Code>
                        <h3>Wallets</h3>
                        <p>
                            Upload transactions are signed up to 150 at a time, in one call to the signer, so a wallet asks once per batch. Not every wallet signs version 1 transactions;
                            a wallet lists what it signs in <code>supportedTransactionVersions</code>, so pass <code>version</code> from there.
                        </p>
                        <h3>Without a Kit client</h3>
                        <p>Give any of the calls a way to send one transaction and a way to read an account, and pass <code>authority</code>:</p>
                        <Code lang="ts">{`const transport: Transport = {
    send: (transaction) => send(transaction.instructions),
    read: async (address) => (await connection.getAccountInfo(new PublicKey(address)))?.data ?? null,
};`}</Code>
                        <h3>The plan layer</h3>
                        <p>
                            <code>planSend</code> returns what <code>sendWithArgument</code> would do: the upload, or <code>null</code> when the argument fits, and the final transaction.
                            Each is a Kit transaction message, so you can add instructions, simulate, or hand it to a sponsor or a multisig.
                        </p>
                        <p>
                            <code>upload.next(accountData)</code> is the decision the one-call functions loop over: given what the account holds now, the transactions still needed.
                        </p>
                        <Code lang="ts">{`for (let todo; (todo = upload.next(await read())).length; ) {
    await client.sendTransaction(todo[0]!); // the first goes alone: it may be the create
    await Promise.allSettled(todo.slice(1).map((write) => client.sendTransaction(write)));
}
await client.sendTransaction(transaction);`}</Code>
                    </section>

                    <section id="recover">
                        <h2>When it goes wrong</h2>
                        <p>
                            Everything that can be checked is checked before anything is spent: the final transaction must fit, the program must be on the cluster, and the payer must
                            cover the deposit and fees. After that, the only recovery you need is to run the same call again: it reads the account and sends only what is still needed.
                            If your data differs from run to run, pass <code>seed</code> to name the buffer. If your own instructions fail, the buffer is closed, the deposit comes
                            back, and their error is thrown as it is.
                        </p>
                        <Table
                            head={[<code>error.reason</code> as unknown as string, "What happened"]}
                            rows={[
                                [<code>create</code>, "The buffer wasn't created. Nothing is held."],
                                [<code>incomplete</code>, "Chunks are missing, and three batches in a row landed nothing."],
                                [<code>send</code>, "Your transaction failed, and so did closing the buffer."],
                                [<code>size</code>, "An account of another size is at that address and couldn't be closed."],
                            ]}
                        />
                        <p>
                            <code>error.address</code> is the buffer and <code>error.cause</code> the underlying error. A transaction that closes a buffer can land only once, so rerunning a
                            call that failed cannot run your instructions twice. A call that resolved is done: calling again is a new send.
                        </p>
                        <p>
                            A process killed mid-upload cannot clean up, and the chain doesn't record why an account exists. So <code>findBuffers</code> lists what holds a deposit and
                            you choose what <code>closeBuffers</code> closes:
                        </p>
                        <Code lang="ts">{`const open = await findBuffers(client.rpc, { authority: client.payer.address });
const refunded = await closeBuffers(client, open);`}</Code>
                    </section>

                    <section id="deploy">
                        <h2>Your own sigmabuffer</h2>
                        <p>One transaction deploys a copy with your key compiled in. No toolchain is needed.</p>
                        <Code lang="ts">{`const deployment = await getSigmaBufferDeployment({ authority: client.payer.address, deployer: client.payer });
await client.sendTransaction(deployment.instructions);
const program = deployment.programAddress;`}</Code>
                        <ul>
                            <li><code>authority</code> is the only key that can ever write to or close the program's accounts. It doesn't sign the deploy, so it can be a key on a server.</li>
                            <li><code>deployer</code> signs, pays and keeps the upgrade authority. Pass <code>upgradeAuthority</code> to hand that over, or <code>immutable: true</code> to drop it.</li>
                        </ul>
                        <p>Then pass <code>program</code> to <code>publish</code>. Or deploy from the <a className="link" href="/?program=sigmabuffer#try">homepage</a> with your wallet.</p>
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
                        <p>From the <a className="link" href="/?program=sigmabuffer#try">homepage</a>, from the <a className="link" href="#deploy">SDK</a>, or with the CLI:</p>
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
                            <li>A nanobuffer account whose authority is your key is not proof that you wrote it: Assign needs no signature from the new authority. Use <code>read</code>, which requires the authority's signature, or a sigmabuffer.</li>
                            <li>Both programs are hand-written sBPF assembly, fuzzed against reference models and mutation-tested. Read the <a className="link" href={`${REPO}/blob/main/AUDIT.md`} target="_blank" rel="noopener">audit notes</a>.</li>
                        </ul>
                    </section>
                </main>
            </div>

            <Footer />
        </>
    );
}
