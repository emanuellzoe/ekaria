import { Connection, PublicKey } from "@solana/web3.js";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC ?? "https://api.devnet.solana.com";
const PROGRAM = process.env.NEXT_PUBLIC_LEDGER_PROGRAM_ID ?? "";
const AUTHORITY = process.env.NEXT_PUBLIC_AGENT_AUTHORITY ?? "";

export const chainConfigured = () => Boolean(PROGRAM && AUTHORITY);
const conn = () => new Connection(RPC, "confirmed");
/** Without web3.js' own 429 retries (they log noisy errors); getTx retries with its own backoff. */
const quietConn = () => new Connection(RPC, { commitment: "confirmed", disableRetryOnRateLimit: true });

export const isRateLimit = (e: unknown) => /429|too many requests/i.test(String(e));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * getTransaction with patient retries. The free public devnet RPC rate-limits bursts (HTTP 429), which says
 * nothing about the data, so back off and try again instead of reporting an error.
 */
export async function getTx(sig: string) {
  let last: unknown;
  for (const delay of [0, 1500, 3500, 7000, 12000]) {
    if (delay) await wait(delay + Math.random() * 500);
    try {
      return await quietConn().getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    } catch (e) {
      last = e;
      if (!isRateLimit(e)) throw e;
    }
  }
  throw last;
}

export function agentPda() {
  return PublicKey.findProgramAddressSync([Buffer.from("agent"), new PublicKey(AUTHORITY).toBuffer()], new PublicKey(PROGRAM))[0];
}

/**
 * Agent account (decoded without the IDL). Layout:
 * 8 discriminator | authority 32 | preset 1 | status 1 | commit_count 8 | attest_count 8 |
 * next_attest_seq 8 | rescue_count 8 | head 32 | bump 1
 */
export async function readAgentOnchain() {
  const info = await conn().getAccountInfo(agentPda());
  if (!info) return null;
  const d = info.data;
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return {
    pda: agentPda().toBase58(),
    halted: d[41] === 1,
    commitCount: Number(v.getBigUint64(42, true)),
    attestCount: Number(v.getBigUint64(50, true)),
    head: bytesToHex(d.subarray(74, 106)),
  };
}

// Discriminator event Anchor = sha256("event:<Nama>")[0..8]
const COMMIT_DISC = bytesToHex(sha256(utf8ToBytes("event:DecisionCommitted")).subarray(0, 8));

/**
 * Read the DecisionCommitted event from a commit transaction. Event layout:
 * disc 8 | agent 32 | seq 8 | hash 32 | mode 1 | mint 32 | head 32 | committed_at 8
 */
export async function readCommitEvent(sig: string) {
  const tx = await getTx(sig);
  if (!tx) return null;
  if (tx.meta?.err) return { failed: true as const };
  const agent = agentPda();
  for (const line of tx.meta?.logMessages ?? []) {
    if (!line.startsWith("Program data: ")) continue;
    const b = Uint8Array.from(atob(line.slice(14)), (c) => c.charCodeAt(0));
    if (b.length < 153 || bytesToHex(b.subarray(0, 8)) !== COMMIT_DISC) continue;
    if (!new PublicKey(b.subarray(8, 40)).equals(agent)) continue;
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return {
      failed: false as const,
      seq: Number(v.getBigUint64(40, true)),
      hash: bytesToHex(b.subarray(48, 80)),
      /** Chain tip right after this decision was committed. */
      head: bytesToHex(b.subarray(113, 145)),
      committedAt: Number(v.getBigInt64(145, true)),
      blockTime: tx.blockTime ?? null,
    };
  }
  return null;
}
