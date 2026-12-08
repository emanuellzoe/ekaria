import { Connection, PublicKey } from "@solana/web3.js";

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC ?? "https://api.devnet.solana.com";
const PROGRAM = process.env.NEXT_PUBLIC_LEDGER_PROGRAM_ID ?? "";
const AUTHORITY = process.env.NEXT_PUBLIC_AGENT_AUTHORITY ?? "";

export const chainConfigured = () => Boolean(PROGRAM && AUTHORITY);

function u64le(n: number) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, BigInt(n), true);
  return b;
}

export function agentPda() {
  return PublicKey.findProgramAddressSync([Buffer.from("agent"), new PublicKey(AUTHORITY).toBuffer()], new PublicKey(PROGRAM))[0];
}

export function decisionPda(seq: number) {
  return PublicKey.findProgramAddressSync([Buffer.from("decision"), agentPda().toBuffer(), u64le(seq)], new PublicKey(PROGRAM))[0];
}

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/**
 * Baca hash dari akun Decision langsung lewat RPC (tanpa IDL).
 * Layout: 8 discriminator | agent 32 | seq 8 | hash 32 | mode 1 | mint 32 | committed_at 8 | status 1 ...
 */
export async function readDecisionOnchain(seq: number) {
  const conn = new Connection(RPC, "confirmed");
  const pda = decisionPda(seq);
  const info = await conn.getAccountInfo(pda);
  if (!info) return { pda: pda.toBase58(), exists: false as const };
  const d = info.data;
  const hash = toHex(d.subarray(48, 80));
  const committedAt = Number(new DataView(d.buffer, d.byteOffset + 113, 8).getBigInt64(0, true));
  const status = d[121] === 1 ? "attested" : "committed";
  return { pda: pda.toBase58(), exists: true as const, hash, committedAt, status };
}
