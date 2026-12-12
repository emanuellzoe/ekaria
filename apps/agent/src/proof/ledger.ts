import { AnchorProvider, BN, Program, Wallet, utils, type Idl } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { hashBytes, hashHex, type Decision, type Mode, type Outcome, type PresetName } from "@ekaria/shared";
import { config } from "../config.js";
import { logger } from "../log.js";

const log = logger("proof");

const IDL_PATH = fileURLToPath(new URL("../../../../target/idl/ekaria_ledger.json", import.meta.url));

const MODE_CODE: Record<Mode, number> = { trend: 0, grid: 1, halt: 2 };
/** SPL Memo program: carries the public forecast in the same transaction as the commit. */
const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
export const FORECAST_MEMO_PREFIX = "ekaria:fc:";

/** Compact public copy of a decision's forecast, readable by anyone straight from the transaction. */
export function forecastMemo(d: Decision, poolName: string): string | null {
  if (!d.forecast?.candles.length) return null;
  return FORECAST_MEMO_PREFIX + JSON.stringify({
    s: d.seq,
    p: d.pool,
    n: poolName.slice(0, 40),
    t: d.forecast.candles[0]!.t,
    m: d.forecast.model,
    r: d.forecast.regime ?? null,
    c: d.forecast.candles.map((k) => [k.o, k.h, k.l, k.c]),
  });
}
export type ExitKind = "rug_shield" | "kill_switch";
const EXIT_CODE: Record<ExitKind, number> = { rug_shield: 0, kill_switch: 1 };
const PRESET_CODE: Record<PresetName, number> = { safe: 0, balanced: 1, aggressive: 2 };

/** USD → pico-USD (u64). */
export const toPico = (usd: number) => new BN(BigInt(Math.max(0, Math.round(usd * 1e12))).toString());
/** USD → micro-USD (u64). */
export const toMicro = (usd: number) => new BN(Math.max(0, Math.round(usd * 1e6)).toString());

export interface Ledger {
  readonly kind: "onchain" | "local";
  ensureAgent(preset: PresetName): Promise<void>;
  nextSeq(): Promise<number>;
  commit(d: Decision, memo?: string | null): Promise<{ hash: string; sig: string | null }>;
  attest(o: Outcome): Promise<string | null>;
  updateHealth(mint: string, score: number, reason: string): Promise<string | null>;
  nextRescueSeq(): Promise<number>;
  recordRescue(seq: number, mint: string, liqBefore: number, liqAfter: number, exitPrice: number, kind: ExitKind): Promise<string | null>;
  finalizeRescue(seq: number, priceAfter1h: number): Promise<string | null>;
  setStatus(halted: boolean): Promise<string | null>;
}

export function loadKeypair(path = config.OPERATOR_KEYPAIR_PATH): Keypair {
  const raw = JSON.parse(readFileSync(path, "utf8")) as number[];
  return Keypair.fromSecretKey(Uint8Array.from(raw));
}

/** Local ledger for dry mode: computes hashes only, never touches the network. */
class LocalLedger implements Ledger {
  readonly kind = "local" as const;
  private seq = 0;
  private rescueSeq = 0;
  async ensureAgent() {}
  async nextSeq() { return this.seq; }
  async commit(d: Decision) { this.seq = d.seq + 1; return { hash: hashHex(d), sig: null }; }
  async attest() { return null; }
  async updateHealth() { return null; }
  async nextRescueSeq() { return this.rescueSeq; }
  async recordRescue(seq: number) { this.rescueSeq = seq + 1; return null; }
  async finalizeRescue() { return null; }
  async setStatus() { return null; }
}

class OnchainLedger implements Ledger {
  readonly kind = "onchain" as const;
  readonly agentPda: PublicKey;
  constructor(private program: Program, private authority: Keypair) {
    [this.agentPda] = PublicKey.findProgramAddressSync([Buffer.from("agent"), authority.publicKey.toBuffer()], program.programId);
  }
  private get m() { return this.program.methods as any; } // IDL dimuat dinamis
  private async agent(): Promise<any | null> {
    return (this.program.account as any).agent.fetchNullable(this.agentPda);
  }

  async ensureAgent(preset: PresetName) {
    if (await this.agent()) return;
    const sig = await this.m.initAgent(PRESET_CODE[preset]).accounts({ authority: this.authority.publicKey }).rpc();
    log.info("Agent account created", { pda: this.agentPda.toBase58(), sig });
  }
  async nextSeq() { return Number((await this.agent()).commitCount); }
  async nextRescueSeq() { return Number((await this.agent()).rescueCount); }

  async commit(d: Decision, memo?: string | null) {
    const hash = hashBytes(d);
    const post = memo ? [new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from(memo, "utf8") })] : [];
    const sig = await this.m
      .commitDecision(new BN(d.seq), Array.from(hash), MODE_CODE[d.mode], new PublicKey(d.token))
      .accounts({ authority: this.authority.publicKey })
      .postInstructions(post)
      .rpc();
    return { hash: Buffer.from(hash).toString("hex"), sig };
  }

  async attest(o: Outcome) {
    const sigBytes = o.swapSig ? Array.from(utils.bytes.bs58.decode(o.swapSig)) : new Array(64).fill(0);
    return this.m
      .attestOutcome(new BN(o.seq), sigBytes, toPico(o.priceIn), toPico(o.priceOut), toMicro(o.sizeUsd), Math.round(o.pnlBps))
      .accounts({ authority: this.authority.publicKey })
      .rpc();
  }

  async updateHealth(mint: string, score: number, reason: string) {
    return this.m
      .updateHealth(new PublicKey(mint), score, Array.from(hashBytes(reason)))
      .accounts({ authority: this.authority.publicKey })
      .rpc();
  }

  async recordRescue(seq: number, mint: string, liqBefore: number, liqAfter: number, exitPrice: number, kind: ExitKind) {
    return this.m
      .recordRescue(new BN(seq), new PublicKey(mint), toMicro(liqBefore), toMicro(liqAfter), toPico(exitPrice), EXIT_CODE[kind])
      .accounts({ authority: this.authority.publicKey })
      .rpc();
  }

  async finalizeRescue(seq: number, priceAfter1h: number) {
    return this.m.finalizeRescue(new BN(seq), toPico(priceAfter1h)).accounts({ authority: this.authority.publicKey }).rpc();
  }

  async setStatus(halted: boolean) {
    return this.m.setStatus(halted ? 1 : 0).accounts({ authority: this.authority.publicKey }).rpc();
  }
}

export function createLedger(): Ledger {
  if (config.RUN_MODE === "dry") return new LocalLedger();
  if (!existsSync(IDL_PATH)) throw new Error(`IDL not found at ${IDL_PATH}. Run 'anchor build' first.`);
  if (!config.LEDGER_PROGRAM_ID) throw new Error("LEDGER_PROGRAM_ID is empty");

  const idl = JSON.parse(readFileSync(IDL_PATH, "utf8")) as Idl;
  idl.address = config.LEDGER_PROGRAM_ID;
  const authority = loadKeypair();
  const conn = new Connection(config.ledgerRpc, "confirmed");
  const provider = new AnchorProvider(conn, new Wallet(authority), { commitment: "confirmed" });
  log.info("ledger on-chain", { rpc: config.ledgerRpc, program: idl.address, authority: authority.publicKey.toBase58() });
  return new OnchainLedger(new Program(idl, provider), authority);
}
