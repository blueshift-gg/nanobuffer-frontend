import { NANOBUFFER_COMPUTE_UNITS, NanoBuffer, SIGMABUFFER_COMPUTE_UNITS, SigmaBuffer, getSigmaBufferProgram } from "@sdk";
import type { Address } from "@solana/kit";
import type { Variant } from "./Code";

declare const __NANOBUFFER_BYTES__: number;

const PLACEHOLDER = "11111111111111111111111111111112" as Address;

/** Headline numbers, computed from the SDK and the built programs so they can't drift. */
function compute(variant: Variant) {
    const units = variant === "nano" ? NANOBUFFER_COMPUTE_UNITS.write : SIGMABUFFER_COMPUTE_UNITS.write;
    // The biggest write: one full 4096-byte transaction.
    const opts = { buffer: PLACEHOLDER, authority: PLACEHOLDER, version: 1 as const };
    const data = new Uint8Array(64 * 1024);
    const plan = variant === "nano" ? new NanoBuffer(data, opts) : new SigmaBuffer(data, { ...opts, programAddress: PLACEHOLDER });
    return {
        bytes: variant === "nano" ? __NANOBUFFER_BYTES__ : getSigmaBufferProgram(PLACEHOLDER).length,
        units: `${units(1)}–${units(plan.shards[1]!.bytes.length)} CU`,
        minUnits: units(1),
        maxUnits: units(plan.shards[1]!.bytes.length),
    };
}

const cache = new Map<Variant, ReturnType<typeof compute>>();

export function metrics(variant: Variant) {
    if (!cache.has(variant)) cache.set(variant, compute(variant));
    return cache.get(variant)!;
}
