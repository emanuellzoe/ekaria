import type { Decision, Outcome, RescueEvent } from "@ekaria/shared";

export interface Status {
  running: boolean;
  halted: boolean;
  runMode: string;
  preset: string;
  ledger: string;
  seq: number;
  commits: number;
  attests: number;
  cashUsd: number;
  equityUsd: number;
  peakEquityUsd: number;
  drawdownPct: number;
  tradesToday: number;
  commitPolicy: string;
  blacklisted: number;
  positions: { mint: string; pool: string; qty: number; entryPrice: number; priceUsd: number; valueUsd: number; pnlPct: number; mode: string }[];
  lastMode: { token: string; mode: string; reason: string; router: string } | null;
  lastCycleAt: number;
  lastError: string | null;
  /** Set when the data comes from the static snapshot (agent not live). */
  snapshotAt?: number;
}

export interface DecisionRow {
  seq: number;
  decision: Decision;
  hash: string;
  commitSig: string | null;
  status: "committed" | "attested";
  outcome: Outcome | null;
  attestSig: string | null;
}

export interface HealthRow {
  mint: string;
  pool: string;
  name: string;
  score: number;
  reason: string;
  factors_json: string;
  updated_at: number;
  onchain_sig: string | null;
}

export type { RescueEvent };
