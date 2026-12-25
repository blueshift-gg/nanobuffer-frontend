import { getTransactionMessageComputeUnitLimit, type Address } from "@solana/kit";
import { NanoBuffer } from "@sdk";
import { SigmaBuffer } from "@sdk/sigma";
import type { Variant } from "./Code";

declare const __NANOBUFFER_BYTES__: number;

const PLACEHOLDER = "11111111111111111111111111111112" as Address;
// A program can't pay fees, so the plan's signer is another key.
const SIGNER = "11111111111111111111111111111113" as Address;

// Nothing is sent: a plan needs no network, only an account that reads as absent.
const transport = { send: async () => {}, read: async () => null };
const offline = { nano: new NanoBuffer({ transport }), sigma: new SigmaBuffer(PLACEHOLDER, { transport }) };

/** What one write of `bytes` would send, from the SDK's own planner: nanobuffer with an instruction of yours, sigmabuffer as a table left open. */
export async function plan(variant: Variant, bytes: number) {
    const data = new Uint8Array(bytes);
    const write = variant === "nano"
        ? offline.nano.write(data, (d) => [{ programAddress: PLACEHOLDER, accounts: d.accounts, data: d.bytes }])
        : offline.sigma.write(data, { seed: "table" });
    const p = await write.transactions([SIGNER]);
    return { inline: !p.address, transactions: p.transactions.length + (p.last ? 1 : 0), last: !!p.last, deposit: p.deposit };
}

/** Headline numbers, read from the SDK's own plans and the built programs so they can't drift. */
async function compute(variant: Variant) {
    const plan = async (bytes: number) => (await offline[variant].write(new Uint8Array(bytes), { seed: "metrics" }).transactions([SIGNER])).transactions;
    const limit = (transaction: Awaited<ReturnType<typeof plan>>[number]) => getTransactionMessageComputeUnitLimit(transaction)!;
    // The biggest write is one full 4096-byte transaction. The smallest is one byte: the chunk after a full first one.
    const full = await plan(64 * 1024);
    const first = full[0]!.instructions.at(-1)!.data!.length - 4;
    const [minUnits, maxUnits] = [limit((await plan(first + 1))[1]!), limit(full[1]!)];
    return {
        bytes: variant === "nano" ? __NANOBUFFER_BYTES__ : SigmaBuffer.bytecode(PLACEHOLDER).length,
        units: `${minUnits}–${maxUnits} CU`,
        minUnits,
        maxUnits,
    };
}

const computed = { nano: await compute("nano"), sigma: await compute("sigma") };

export const metrics = (variant: Variant) => computed[variant];
