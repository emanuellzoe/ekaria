import { Connection, PublicKey } from "@solana/web3.js";

const cache = new Map<string, number>();

/** Ambil desimal mint SPL (offset 44 di layout Mint). */
export async function getMint(conn: Connection, mint: PublicKey): Promise<number> {
  const k = mint.toBase58();
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  const info = await conn.getAccountInfo(mint);
  if (!info) throw new Error(`mint ${k} tidak ditemukan`);
  const decimals = info.data[44]!;
  cache.set(k, decimals);
  return decimals;
}
