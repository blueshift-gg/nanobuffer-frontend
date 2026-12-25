import { getTransactionMessageComputeUnitLimit, type Address } from "@solana/kit";
import { NanoBuffer } from "@blueshift-gg/nanobuffer";
import { SigmaBuffer } from "@blueshift-gg/sigmabuffer";
import type { Variant } from "./Code";

/** Size of the deployed nanobuffer program (deploy/nanobuffer.so in blueshift-gg/nanobuffer). */
const NANOBUFFER_BYTES = 752;

const PLACEHOLDER = "11111111111111111111111111111112" as Address;
// A program can't pay fees, so the plan's signer is another key.
const SIGNER = "11111111111111111111111111111113" as Address;

// Nothing is sent: a plan needs no network, only an account that reads as absent.
const transport = { send: async () => {}, read: async () => null };
const offline = { nano: new NanoBuffer({ transport }), sigma: new SigmaBuffer(PLACEHOLDER, { transport }) };

/** Headline numbers, read from the SDK's own plans and the built programs so they can't drift. */
async function compute(variant: Variant) {
    const plan = async (bytes: number) => (await offline[variant].write(new Uint8Array(bytes), { seed: "metrics" }).transactions([SIGNER])).transactions;
    const limit = (transaction: Awaited<ReturnType<typeof plan>>[number]) => getTransactionMessageComputeUnitLimit(transaction)!;
    // The biggest write is one full 4096-byte transaction. The smallest is one byte: the chunk after a full first one.
    const full = await plan(64 * 1024);
    const first = full[0]!.instructions.at(-1)!.data!.length - 4;
    const [minUnits, maxUnits] = [limit((await plan(first + 1))[1]!), limit(full[1]!)];
    return {
        bytes: variant === "nano" ? NANOBUFFER_BYTES : SigmaBuffer.bytecode(PLACEHOLDER).length,
        units: `${minUnits}–${maxUnits} CU`,
        minUnits,
        maxUnits,
    };
}

const computed = { nano: await compute("nano"), sigma: await compute("sigma") };

export const metrics = (variant: Variant) => computed[variant];
