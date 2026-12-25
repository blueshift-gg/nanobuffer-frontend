import { getAddressDecoder, getBase58Decoder, getAddressEncoder, type Address, type Base58EncodedBytes } from "@solana/kit";
import { LOADER_PROGRAMDATA_HEADER, getSigmaBufferProgram } from "@sdk";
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

export type ProgramStatus =
    | { kind: "upgradeable"; programData: Address; lamports: bigint; authority: Address; builtFor: boolean }
    | { kind: "locked"; programData: Address; builtFor: boolean }
    | { kind: "missing" };

/** A loader-v3 program's upgrade authority, and whether it is sigmabuffer built for `wallet`. */
export async function programStatus(rpc: Rpc, program: Address, wallet: Address): Promise<ProgramStatus> {
    const prog = await getAccountBytes(rpc, program);
    if (!prog || prog.length < 36) return { kind: "missing" };
    const programData = getAddressDecoder().decode(prog.subarray(4, 36));
    const { value } = await rpc.getAccountInfo(programData, { encoding: "base64", commitment: "confirmed" }).send();
    if (!value) return { kind: "missing" };
    const data = Uint8Array.from(atob(value.data[0]), (c) => c.charCodeAt(0));
    const builtFor = equalBytes(data.subarray(LOADER_PROGRAMDATA_HEADER), getSigmaBufferProgram(wallet));
    if (data[12] !== 1) return { kind: "locked", programData, builtFor };
    return { kind: "upgradeable", programData, lamports: BigInt(value.lamports), authority: getAddressDecoder().decode(data.subarray(13, 45)), builtFor };
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}
