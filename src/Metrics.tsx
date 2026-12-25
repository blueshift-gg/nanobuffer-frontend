import { getTransactionMessageComputeUnitLimit, type Address } from "@solana/kit";
import { planUpload } from "@sdk";
import { getSigmaBufferProgram } from "@sdk/sigma";
import type { Variant } from "./Code";

declare const __NANOBUFFER_BYTES__: number;

const PLACEHOLDER = "11111111111111111111111111111112" as Address;

/** Headline numbers, read from the SDK's own plans and the built programs so they can't drift. */
async function compute(variant: Variant) {
    const program = variant === "nano" ? undefined : PLACEHOLDER;
    const units = async (bytes: number, chunk: number) =>
        getTransactionMessageComputeUnitLimit((await planUpload(new Uint8Array(bytes), { authority: PLACEHOLDER, program, seed: "metrics" })).writes[chunk]!)!;
    // The smallest write, and the biggest: one full 4096-byte transaction.
    const [minUnits, maxUnits] = await Promise.all([units(1, 0), units(64 * 1024, 1)]);
    return {
        bytes: variant === "nano" ? __NANOBUFFER_BYTES__ : getSigmaBufferProgram(PLACEHOLDER).length,
        units: `${minUnits}–${maxUnits} CU`,
        minUnits,
        maxUnits,
    };
}

const computed = { nano: await compute("nano"), sigma: await compute("sigma") };

export const metrics = (variant: Variant) => computed[variant];
