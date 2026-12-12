import { Connection, PublicKey } from "@solana/web3.js";

const cache = new Map<string, number>();

/** Read an SPL mint's decimals (offset 44 in the Mint layout). */
export async function getMint(conn: Connection, mint: PublicKey): Promise<number> {
  const k = mint.toBase58();
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  const info = await conn.getAccountInfo(mint);
  if (!info) throw new Error(`mint ${k} not found`);
  const decimals = info.data[44]!;
  cache.set(k, decimals);
  return decimals;
}
