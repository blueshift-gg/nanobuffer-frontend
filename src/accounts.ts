import { getAddressDecoder, getBase58Decoder, getAddressEncoder, type Address, type Base58EncodedBytes } from "@solana/kit";
import { LOADER_PROGRAMDATA_HEADER, getSigmaBufferAuthority } from "@sdk";
import { getAccountBytes, type Rpc } from "./solana";

export interface BufferEntry {
    address: Address;
    /** Account size, header included. */
    space: number;
    lamports: bigint;
}

const b58 = (bytes: Uint8Array) => getBase58Decoder().decode(bytes) as Base58EncodedBytes;
const concat = (...parts: Uint8Array[]) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) out.set(p, (at += p.length) - p.length);
    return out;
};

/** Gives up on a slow RPC instead of leaving a spinner up forever. */
function withTimeout<T>(p: Promise<T>, ms = 15_000): Promise<T> {
    return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("The network took too long to answer.")), ms))]);
}

/**
 * Buffers a wallet still has a deposit in. nanobuffer stores the authority in
 * the first 32 bytes, so one filtered lookup finds them; every account a
 * sigmabuffer program owns belongs to its one authority. Only sizes and
 * balances are fetched, not the data.
 */
export async function listBuffers(rpc: Rpc, program: Address, authority?: Address): Promise<BufferEntry[]> {
    const filters = authority ? [{ memcmp: { offset: 0n, bytes: b58(getAddressEncoder().encode(authority) as Uint8Array), encoding: "base58" as const } }] : [];
    const found = await withTimeout(
        rpc.getProgramAccounts(program, { encoding: "base64", commitment: "confirmed", dataSlice: { offset: 0, length: 0 }, filters }).send(),
    );
    return found
        .map(({ pubkey, account }) => ({ address: pubkey, space: Number(account.space), lamports: BigInt(account.lamports) }))
        .sort((a, b) => b.space - a.space);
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
        writer: getSigmaBufferAuthority(data.subarray(LOADER_PROGRAMDATA_HEADER)),
        upgradeAuthority: data[12] === 1 ? getAddressDecoder().decode(data.subarray(13, 45)) : null,
        lamports: BigInt(value.lamports),
    };
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}
