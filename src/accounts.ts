import { getAddressDecoder, type Address } from "@solana/kit";
import { SigmaBuffer } from "@blueshift-gg/sigmabuffer";
import { getAccountBytes, type Rpc } from "./solana";

/** Gives up on a slow RPC instead of leaving a spinner up forever. */
export function withTimeout<T>(p: Promise<T>, ms = 15_000): Promise<T> {
    return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("The network took too long to answer.")), ms))]);
}

/** A sigmabuffer program on chain: who can write to it, and who (if anyone) can change it. */
export interface SigmaProgramInfo {
    programData: Address;
    /** The authority baked into its bytecode; null if it isn't sigmabuffer. */
    writer: Address | null;
    /** Null once the program is immutable. */
    upgradeAuthority: Address | null;
    lamports: bigint;
}

export async function sigmaProgramInfo(rpc: Rpc, program: Address): Promise<SigmaProgramInfo | null> {
    const prog = await getAccountBytes(rpc, program);
    if (!prog || prog.length < 36) return null;
    const programData = getAddressDecoder().decode(prog.subarray(4, 36));
    const { value } = await rpc.getAccountInfo(programData, { encoding: "base64", commitment: "confirmed" }).send();
    if (!value) return null;
    const data = Uint8Array.from(atob(value.data[0]), (c) => c.charCodeAt(0));
    return {
        programData,
        writer: SigmaBuffer.authority(data),
        upgradeAuthority: data[12] === 1 ? getAddressDecoder().decode(data.subarray(13, 45)) : null,
        lamports: BigInt(value.lamports),
    };
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}
