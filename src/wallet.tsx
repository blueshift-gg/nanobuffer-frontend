import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createSolanaRpc, generateKeyPairSigner, getTransactionDecoder, getTransactionEncoder, lamports, type Signature, type Transaction } from "@solana/kit";
import { useSignTransactions } from "@solana/react";
import { useConnect, useDisconnect, useWallets, type UiWallet, type UiWalletAccount } from "@wallet-standard/react";
import { getWalletAccountFeature } from "@wallet-standard/ui-features";
import type { SolanaSignTransactionFeature } from "@solana/wallet-standard-features";
import { CLUSTERS, confirmAll, keypairBatchSigner, sol, type BatchSigner, type Cluster, type ClusterId, type Rpc } from "./solana";

const SIGN_TRANSACTION = "solana:signTransaction";
const NETWORKS = Object.values(CLUSTERS);

/** Turns a connected wallet account into a BatchSigner (one approval per batch). */
function WalletBridge({ account, chain, onSigner }: { account: UiWalletAccount; chain: `solana:${string}`; onSigner: (s: BatchSigner) => void }) {
    // useSignTransactions returns a new function every render; keep the latest in a
    // ref so the signer below stays the same object for as long as the account does.
    // A new signer each render would loop: App stores it, re-renders us, and every
    // effect keyed on the signer refetches from the RPC.
    const signTransactions = useSignTransactions(account, chain);
    const signRef = useRef(signTransactions);
    signRef.current = signTransactions;
    const signer = useMemo<BatchSigner>(() => {
        const encoder = getTransactionEncoder();
        const decoder = getTransactionDecoder();
        const feature = getWalletAccountFeature(account, SIGN_TRANSACTION) as SolanaSignTransactionFeature[typeof SIGN_TRANSACTION];
        return {
            address: account.address as BatchSigner["address"],
            label: account.label ?? "Wallet",
            versions: feature.supportedTransactionVersions ?? ["legacy", 0],
            async signAll(txs: Transaction[]) {
                const out = await signRef.current(...txs.map((tx) => ({ transaction: new Uint8Array(encoder.encode(tx)) })));
                return out.map(({ signedTransaction }) => decoder.decode(signedTransaction) as Transaction);
            },
        };
    }, [account, chain]);
    useEffect(() => onSigner(signer), [signer, onSigner]);
    return null;
}

function WalletOption({ wallet, onConnected }: { wallet: UiWallet; onConnected: (a: UiWalletAccount) => void }) {
    const [connecting, connect] = useConnect(wallet);
    const [error, setError] = useState("");
    return (
        <li>
            <button
                type="button"
                className="wallet-option"
                disabled={connecting}
                onClick={async () => {
                    setError("");
                    try {
                        const accounts = await connect();
                        if (accounts[0]) onConnected(accounts[0]);
                    } catch (e) {
                        setError((e as Error).message || "The wallet didn't connect.");
                    }
                }}
            >
                <img src={wallet.icon} alt="" width={28} height={28} />
                <span>{connecting ? `Connecting to ${wallet.name}…` : wallet.name}</span>
            </button>
            {error && <p className="error small">{error}</p>}
        </li>
    );
}

function Disconnect({ wallet, onDone }: { wallet: UiWallet; onDone: () => void }) {
    const [, disconnect] = useDisconnect(wallet);
    return (
        <button type="button" className="btn" onClick={async () => { await disconnect().catch(() => {}); onDone(); }}>
            Disconnect
        </button>
    );
}

export function WalletControl({ cluster, onCluster, notice, rpc, signer, onSigner, open, onOpenChange }: {
    cluster: Cluster;
    onCluster: (id: ClusterId) => void;
    /** Something wrong with the chosen network, said where the network is chosen. */
    notice?: string;
    rpc: Rpc;
    signer: BatchSigner | null;
    onSigner: (s: BatchSigner | null) => void;
    /** The picker's open state lives with the caller, so the page's own buttons can open it. */
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const wallets = useWallets();
    const usable = wallets.filter((w) => w.features.includes(SIGN_TRANSACTION) && w.chains.some((c) => c.startsWith("solana:")));
    const [account, setAccount] = useState<UiWalletAccount | null>(null);
    const setOpen = onOpenChange;
    const [balance, setBalance] = useState<bigint | null>(null);
    const [burnerBusy, setBurnerBusy] = useState(false);
    const [note, setNote] = useState("");
    const dialog = useRef<HTMLDivElement>(null);
    const owner = account ? wallets.find((w) => w.accounts.some((a) => a.address === account.address)) : undefined;
    const chainOk = !account || account.chains.includes(cluster.chain);

    useEffect(() => {
        if (!signer) return setBalance(null);
        let live = true;
        const owner = signer.address;
        const load = () => rpc.getBalance(owner, { commitment: "confirmed" }).send().then((r) => live && setBalance(r.value)).catch(() => {});
        load();
        // Refresh now and then while the tab is visible, and on coming back to it.
        const t = setInterval(() => document.visibilityState === "visible" && load(), 30_000);
        const onVisible = () => document.visibilityState === "visible" && load();
        document.addEventListener("visibilitychange", onVisible);
        return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
    }, [signer?.address, rpc]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
        addEventListener("keydown", onKey);
        dialog.current?.querySelector<HTMLButtonElement>("button")?.focus();
        return () => removeEventListener("keydown", onKey);
    }, [open]);

    useEffect(() => {
        if (!note) return;
        const t = setTimeout(() => setNote(""), 7000);
        return () => clearTimeout(t);
    }, [note]);

    const useBurner = async () => {
        setBurnerBusy(true);
        setNote("");
        try {
            const kp = await generateKeyPairSigner();
            const amount = cluster.id === "localnet" ? 10_000_000_000n : 1_000_000_000n;
            const { value: blockhash } = await rpc.getLatestBlockhash().send();
            // Airdrops go to the public faucet endpoint: many RPC providers don't serve them.
            const faucet = createSolanaRpc(cluster.faucet ?? cluster.url) as unknown as Rpc & { requestAirdrop: (a: string, l: ReturnType<typeof lamports>) => { send(): Promise<string> } };
            const sig = await faucet.requestAirdrop(kp.address, lamports(amount)).send();
            await confirmAll(rpc, [sig as Signature], blockhash.lastValidBlockHeight, "deploy");
            setAccount(null);
            onSigner(keypairBatchSigner(kp, "Throwaway wallet"));
            setOpen(false);
            setNote(`Added ${sol(amount)} for free. The wallet disappears when you close this tab.`);
        } catch {
            setNote(cluster.id === "devnet" ? "The devnet faucet refused (it rate-limits). Try again in a minute, or connect a wallet." : "The local validator's faucet didn't answer. Is solana-test-validator running?");
        } finally {
            setBurnerBusy(false);
        }
    };

    return (
        <div className="wallet">
            {account && chainOk && <WalletBridge account={account} chain={cluster.chain} onSigner={onSigner} />}
            {signer ? (
                <button type="button" className="wallet-chip" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${signer.label === "Throwaway wallet" ? "Test wallet" : signer.label} on ${cluster.name}`}>
                    <i className={chainOk && !notice ? "" : "bad"} aria-hidden="true" />
                    <span>{cluster.name}</span>
                    <b>{short(signer.address)}</b>
                    {balance !== null && <span className="wallet-bal">{sol(balance)}</span>}
                </button>
            ) : (
                <button type="button" className="btn btn-ink" onClick={() => setOpen(true)} aria-haspopup="dialog">Connect wallet</button>
            )}
            {note && createPortal(<p className="toast" role="status" onClick={() => setNote("")}>{note}</p>, document.body)}
            {open && createPortal(
                <div className="scrim" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
                    <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-title" ref={dialog}>
                        <header className="dialog-head">
                            <h2 id="wallet-title">{signer ? "Wallet" : "Connect a wallet"}</h2>
                            <button type="button" className="dialog-x" onClick={() => setOpen(false)} aria-label="Close">×</button>
                        </header>

                        <div className="dialog-row">
                            <span className="dialog-label">Network</span>
                            <div className="seg" role="radiogroup" aria-label="Network" style={{ "--seg-index": NETWORKS.indexOf(cluster), "--seg-count": NETWORKS.length } as React.CSSProperties}>
                                <span className="seg-thumb" aria-hidden="true" />
                                {NETWORKS.map((c) => (
                                    <button key={c.id} type="button" role="radio" aria-checked={c.id === cluster.id} className={c.id === cluster.id ? "on" : ""} onClick={() => onCluster(c.id)}>{c.name}</button>
                                ))}
                            </div>
                            {notice && <p className="dialog-notice" role="alert">{notice}</p>}
                        </div>

                        {signer ? (
                            <>
                                <div className="dialog-row">
                                    <span className="dialog-label">{signer.label === "Throwaway wallet" ? "Test wallet" : signer.label}</span>
                                    <div className="wallet-card">
                                        <code>{signer.address}</code>
                                        <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(signer.address)}>Copy</button>
                                    </div>
                                    {balance !== null && <p className="wallet-line">{sol(balance)} on {cluster.name}</p>}
                                    {account && !chainOk && <p className="error small">{account.label ?? "This wallet"} doesn't support {cluster.name}. Switch the wallet's network or pick another one here.</p>}
                                </div>
                                {owner ? <Disconnect wallet={owner} onDone={() => { setAccount(null); onSigner(null); setOpen(false); }} /> : (
                                    <button type="button" className="btn" onClick={() => { onSigner(null); setOpen(false); }}>Forget this test wallet</button>
                                )}
                            </>
                        ) : (
                            <div className="dialog-row">
                                <span className="dialog-label">Wallet</span>
                                <ul className="wallet-list">
                                    {usable.map((w) => (
                                        <WalletOption key={w.name} wallet={w} onConnected={(a) => { setAccount(a); setOpen(false); }} />
                                    ))}
                                    {cluster.id !== "mainnet" && (
                                        <li>
                                            <button type="button" className="wallet-option" onClick={useBurner} disabled={burnerBusy}>
                                                <span className="wallet-test" aria-hidden="true">T</span>
                                                <span>
                                                    {burnerBusy ? "Getting free SOL…" : "Use a test wallet"}
                                                    <small>Free {cluster.name.toLowerCase()} SOL. Gone when you close the tab.</small>
                                                </span>
                                            </button>
                                        </li>
                                    )}
                                </ul>
                                {!usable.length && <p className="wallet-line">No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, then reload.</p>}
                            </div>
                        )}
                    </div>
                </div>,
                document.body,
            )}
        </div>
    );
}

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
