import { useEffect, useMemo, useRef, useState } from "react";
import { createSolanaRpc, generateKeyPairSigner, getTransactionDecoder, getTransactionEncoder, lamports, type Signature, type Transaction } from "@solana/kit";
import { useSignTransactions } from "@solana/react";
import { useConnect, useDisconnect, useWallets, type UiWallet, type UiWalletAccount } from "@wallet-standard/react";
import { getWalletAccountFeature } from "@wallet-standard/ui-features";
import type { SolanaSignTransactionFeature } from "@solana/wallet-standard-features";
import { confirmAll, keypairBatchSigner, sol, type BatchSigner, type Cluster, type Rpc } from "./solana";

const SIGN_TRANSACTION = "solana:signTransaction";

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
        <button type="button" className="link" onClick={async () => { await disconnect().catch(() => {}); onDone(); }}>
            Disconnect
        </button>
    );
}

export function WalletControl({ cluster, rpc, signer, onSigner, open, onOpenChange }: {
    cluster: Cluster;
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
                <div className="wallet-on">
                    <span className="wallet-who">
                        <b>{signer.label === "Throwaway wallet" ? "Test wallet" : signer.label}</b> {short(signer.address)}
                        {balance !== null && <span className="wallet-bal">{sol(balance)}</span>}
                    </span>
                    {owner ? <Disconnect wallet={owner} onDone={() => { setAccount(null); onSigner(null); }} /> : (
                        <button type="button" className="link" onClick={() => onSigner(null)}>Forget</button>
                    )}
                </div>
            ) : (
                <button type="button" className="btn btn-ink" onClick={() => setOpen(true)} aria-haspopup="dialog">Connect wallet</button>
            )}
            {account && !chainOk && <p className="error small">{account.label ?? "This wallet"} doesn't support {cluster.name}. Switch the wallet's network or pick another cluster.</p>}
            {note && <p className="toast" role="status" onClick={() => setNote("")}>{note}</p>}
            {open && (
                <div className="scrim" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
                    <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-title" ref={dialog}>
                        <h2 id="wallet-title">Connect a wallet</h2>
                        {usable.length ? (
                            <ul className="wallet-list">
                                {usable.map((w) => (
                                    <WalletOption key={w.name} wallet={w} onConnected={(a) => { setAccount(a); setOpen(false); }} />
                                ))}
                            </ul>
                        ) : (
                            <p>No Solana wallet found in this browser. Install one (Phantom, Solflare, Backpack), then reload.</p>
                        )}
                        {cluster.id !== "mainnet" && (
                            <div className="burner">
                                <p>Just trying it out? Use a test wallet with free {cluster.name.toLowerCase()} SOL. It's gone when you close the tab.</p>
                                <button type="button" className="btn" onClick={useBurner} disabled={burnerBusy}>
                                    {burnerBusy ? "Getting free SOL…" : "Use a test wallet"}
                                </button>
                            </div>
                        )}
                        <button type="button" className="link close" onClick={() => setOpen(false)}>Cancel</button>
                    </div>
                </div>
            )}
        </div>
    );
}

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
