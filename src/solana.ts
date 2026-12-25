import {
    appendTransactionMessageInstructions,
    compileTransaction,
    createSolanaRpc,
    createTransactionMessage,
    getBase64EncodedWireTransaction,
    getSignatureFromTransaction,
    partiallySignTransaction,
    pipe,
    setTransactionMessageFeePayer,
    setTransactionMessageConfig,
    setTransactionMessageLifetimeUsingBlockhash,
    type Address,
    type Instruction,
    type KeyPairSigner,
    type Signature,
    type Transaction,
    isSolanaError,
    SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
} from "@solana/kit";
import { NANOBUFFER_ERRORS, getSetComputeUnitLimitInstruction, getSetLoadedAccountsDataSizeLimitInstruction, type TransactionVersion, type V1TransactionConfig } from "@sdk";

export type ClusterId = "mainnet" | "devnet" | "localnet";

export interface Cluster {
    id: ClusterId;
    name: string;
    /** HTTP RPC for reads and sends. */
    url: string;
    /** Where test-wallet airdrops go: the public endpoint that actually runs the faucet. */
    faucet?: string;
    chain: `solana:${string}`;
}

// RPC endpoints are set at build time (Cloudflare: Settings → Build → Variables).
// They end up in the public JavaScript, so use URLs that are safe to expose
// (keys locked to this site's domain, or a proxy). Unset, the public endpoints are used.
const env = (v: string | undefined, fallback: string) => (v && v.trim()) || fallback;

export const CLUSTERS: Record<ClusterId, Cluster> = {
    mainnet: { id: "mainnet", name: "Mainnet", url: env(import.meta.env.VITE_MAINNET_RPC_URL, "https://api.mainnet-beta.solana.com"), chain: "solana:mainnet" },
    devnet: {
        id: "devnet",
        name: "Devnet",
        url: env(import.meta.env.VITE_DEVNET_RPC_URL, "https://api.devnet.solana.com"),
        faucet: "https://api.devnet.solana.com",
        chain: "solana:devnet",
    },
    localnet: { id: "localnet", name: "Localnet", url: "http://127.0.0.1:8899", faucet: "http://127.0.0.1:8899", chain: "solana:localnet" },
};

export type Rpc = ReturnType<typeof createSolanaRpc>;

export function explorerUrl(cluster: Cluster, kind: "address" | "tx", value: string): string {
    const query =
        cluster.id === "mainnet" ? "" : cluster.id === "devnet" ? "?cluster=devnet" : `?cluster=custom&customUrl=${encodeURIComponent(cluster.url)}`;
    return `https://explorer.solana.com/${kind}/${value}${query}`;
}

export const sol = (lamports: bigint | number) => {
    const v = Number(lamports) / 1e9;
    return `${v < 0.001 && v > 0 ? v.toFixed(6) : v.toFixed(v < 1 ? 4 : 3)} SOL`;
};

/** Signs many transactions with one approval: a wallet, or a throwaway local keypair. */
export interface BatchSigner {
    address: Address;
    label: string;
    /** Transaction versions this signer can sign. */
    versions: readonly TransactionVersion[];
    signAll(transactions: Transaction[]): Promise<Transaction[]>;
}

export function keypairBatchSigner(signer: KeyPairSigner, label: string): BatchSigner {
    return {
        address: signer.address,
        label,
        versions: ["legacy", 0, 1],
        signAll: (txs) => Promise.all(txs.map((tx) => partiallySignTransaction([signer.keyPair], tx))),
    };
}

/** v1 (4096-byte transactions) when the signer supports it, else v0 (1232). */
export const bestVersion = (signer: BatchSigner): 0 | 1 => (signer.versions.includes(1) ? 1 : 0);

export type TransactionInput = Instruction[] | { instructions: Instruction[]; config?: V1TransactionConfig };

export interface SignedBatch {
    transactions: Transaction[];
    lastValidBlockHeight: bigint;
}

/**
 * Compiles one transaction per instruction list, has the authority sign all
 * of them in one approval, then adds any local keypair signatures (new
 * accounts sign CreateAccount).
 */
export async function signBatch(
    rpc: Rpc,
    authority: BatchSigner,
    inputs: TransactionInput[],
    extra: KeyPairSigner[] = [],
    version: 0 | 1 = 0,
): Promise<SignedBatch> {
    const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: "confirmed" }).send();
    const unsigned = inputs.map((input) => {
        const { instructions, config } = Array.isArray(input) ? { instructions: input, config: undefined } : input;
        if (version === 1) {
            return compileTransaction(
                pipe(
                    createTransactionMessage({ version: 1 }),
                    (m) => setTransactionMessageFeePayer(authority.address, m),
                    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
                    (m) => (config ? setTransactionMessageConfig(config, m) : m),
                    (m) => appendTransactionMessageInstructions(instructions, m),
                ),
            );
        }
        return compileTransaction(
            pipe(
                createTransactionMessage({ version: 0 }),
                (m) => setTransactionMessageFeePayer(authority.address, m),
                (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
                (m) => appendTransactionMessageInstructions(instructions, m),
            ),
        );
    });
    let signed = await authority.signAll(unsigned);
    if (extra.length) {
        signed = await Promise.all(
            signed.map((tx) => {
                const needed = extra.filter((kp) => kp.address in tx.signatures);
                return needed.length ? partiallySignTransaction(needed.map((kp) => kp.keyPair), tx) : tx;
            }),
        );
    }
    return { transactions: signed, lastValidBlockHeight: blockhash.lastValidBlockHeight };
}

/**
 * Any error as one plain sentence: the wallet declining, the RPC refusing or
 * rate-limiting (Kit reports those as numbered HTTP transport errors), or else
 * the error's own message. `declined` is what to say if the wallet said no.
 */
export function errorMessage(e: unknown, declined: string): string {
    if (isSolanaError(e, SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR)) {
        const status = e.context.statusCode;
        if (status === 429) return "The network's RPC is rate-limiting this site. Wait a moment and try again.";
        if (status === 401 || status === 403)
            return `The network's RPC refused the request (HTTP ${status}). Public endpoints often block websites; this site needs its own RPC for this network.`;
        return `The network's RPC answered with an error (HTTP ${status}). Try again in a moment.`;
    }
    const message = (e as Error)?.message ?? String(e);
    if (/reject|denied|cancel/i.test(message)) return declined;
    if (/failed to fetch|networkerror|load failed/i.test(message)) return "Couldn't reach the network's RPC. Check your connection and try again.";
    return message;
}

export async function sendRaw(rpc: Rpc, tx: Transaction): Promise<Signature> {
    await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: "base64", skipPreflight: true, maxRetries: 5n }).send();
    return getSignatureFromTransaction(tx);
}

export type ErrorContext = "nanobuffer" | "sigmabuffer" | "deploy";

/** A transaction error as one plain sentence. */
export function describeError(err: unknown, context: ErrorContext): string {
    const custom = (err as { InstructionError?: [number, { Custom?: number | bigint }] })?.InstructionError?.[1]?.Custom;
    if (custom !== undefined) {
        const code = Number(custom);
        if (context === "nanobuffer") return `nanobuffer rejected it: ${NANOBUFFER_ERRORS[code] ?? `error ${code}`}.`;
        if (context === "sigmabuffer") return "Your sigmabuffer rejected it: only its built-in authority can write, and writes must fit the buffer.";
    }
    const text = typeof err === "string" ? err : JSON.stringify(err, (_, v) => (typeof v === "bigint" ? v.toString() : v));
    if (/InsufficientFunds|insufficient/i.test(text)) return "Not enough SOL in the wallet to pay for this.";
    if (/AccountAlreadyInUse|already in use/i.test(text)) return "That account already exists. Start again to get a fresh one.";
    return `The transaction failed: ${text}`;
}

/** Waits until every signature is confirmed. Throws the first failure, or if the batch expired. */
export async function confirmAll(rpc: Rpc, signatures: Signature[], lastValidBlockHeight: bigint, context: ErrorContext): Promise<void> {
    const pending = new Set(signatures);
    while (pending.size) {
        const list = [...pending];
        const { value } = await rpc.getSignatureStatuses(list).send();
        value.forEach((status, i) => {
            if (!status) return;
            if (status.err) throw new Error(describeError(status.err, context));
            if (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized") pending.delete(list[i]!);
        });
        if (!pending.size) return;
        if ((await rpc.getBlockHeight({ commitment: "confirmed" }).send()) > lastValidBlockHeight) {
            throw new Error("The network didn't confirm it in time. Try again.");
        }
        await sleep(700);
    }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How often a signed transaction is rebroadcast; resending is free and idempotent. */
export const REBROADCAST_MS = 1500;

/**
 * Lands one signed transaction: rebroadcasts it every REBROADCAST_MS until it
 * is confirmed (or `landed()` says its effect is visible), and throws if it
 * fails or its blockhash expires first.
 */
export async function land(rpc: Rpc, tx: Transaction, lastValidBlockHeight: bigint, context: ErrorContext, landed?: () => Promise<boolean>): Promise<Signature> {
    const signature = getSignatureFromTransaction(tx);
    for (;;) {
        void sendRaw(rpc, tx).catch(() => {});
        await sleep(REBROADCAST_MS);
        if (landed && (await landed())) return signature;
        const { value } = await rpc.getSignatureStatuses([signature]).send();
        const status = value[0];
        if (status?.err) throw new Error(describeError(status.err, context));
        if (status && status.confirmationStatus !== "processed") return signature;
        if ((await rpc.getBlockHeight({ commitment: "confirmed" }).send()) > lastValidBlockHeight) {
            throw new Error("The network didn't confirm it in time. Try again.");
        }
    }
}

export async function getAccountBytes(rpc: Rpc, address: Address): Promise<Uint8Array | null> {
    const { value } = await rpc.getAccountInfo(address, { encoding: "base64", commitment: "confirmed" }).send();
    if (!value) return null;
    const bin = atob(value.data[0]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

export async function isExecutable(rpc: Rpc, address: Address): Promise<boolean> {
    const { value } = await rpc.getAccountInfo(address, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }).send();
    return !!value?.executable;
}

/**
 * Explicit compute and loaded-data limits for a transaction no planner built
 * (closes, program management). v1 transactions carry them in the config; v0
 * as Compute Budget instructions.
 */
export function withLimits(instructions: Instruction[], version: 0 | 1, units: number, loadedBytes: number): TransactionInput {
    const page = 32 * 1024;
    const loaded = Math.min(64 * 1024 * 1024, Math.ceil((loadedBytes + 64 * 1024) / page) * page);
    if (version === 1) return { instructions, config: { computeUnitLimit: units, loadedAccountsDataSizeLimit: loaded } };
    return [getSetComputeUnitLimitInstruction(units), getSetLoadedAccountsDataSizeLimitInstruction(loaded), ...instructions];
}
