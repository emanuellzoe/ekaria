import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

/** Canonical JSON: keys sorted recursively so the hash is identical in the agent and the Verifier. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

export function hashBytes(value: unknown): Uint8Array {
  return sha256(utf8ToBytes(canonicalJson(value)));
}

export function hashHex(value: unknown): string {
  return bytesToHex(hashBytes(value));
}

/**
 * One hash-chain step, identical to the on-chain program:
 * head_baru = sha256(head_lama || seq (u64 little-endian) || hash_keputusan)
 */
export function chainStep(head: Uint8Array, seq: number, decisionHash: Uint8Array): Uint8Array {
  const buf = new Uint8Array(32 + 8 + 32);
  buf.set(head, 0);
  new DataView(buf.buffer).setBigUint64(32, BigInt(seq), true);
  buf.set(decisionHash, 40);
  return sha256(buf);
}

/** Compute the chain tip from an ordered list of decision hashes starting at seq 0. */
export function chainHead(hashesInOrder: Uint8Array[]): Uint8Array {
  return hashesInOrder.reduce((h, d, seq) => chainStep(h, seq, d), new Uint8Array(32) as Uint8Array);
}

export { bytesToHex, hexToBytes } from "@noble/hashes/utils";
