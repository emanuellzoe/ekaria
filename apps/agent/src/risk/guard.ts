import { GLOBAL_RULES, PRESETS, type PresetName } from "@ekaria/shared";
import type { OrderIntent, Position } from "../strategies/index.js";

export interface RiskState {
  preset: PresetName;
  equityUsd: number;
  peakEquityUsd: number;
  positions: Map<string, Position>;
  tradesToday: number;
  startedAt: number;
  failedSwaps: Map<string, number>; // mint -> waktu gagal
  blacklist: Set<string>; // mint yang pernah di-rescue
  halted: boolean;
}

export type RiskVerdict =
  | { ok: true; order: OrderIntent; note?: string }
  | { ok: false; reason: string };

export function drawdownPct(s: RiskState): number {
  return s.peakEquityUsd > 0 ? ((s.peakEquityUsd - s.equityUsd) / s.peakEquityUsd) * 100 : 0;
}

/**
 * Guardrail keras. Dicek sebelum SETIAP order normal dan tidak bisa dilewati Claude.
 * - Order normal (buy & sell) wajib punya commit on-chain.
 * - Sell selalu diizinkan setelah commit (mengurangi risiko); cooldown restart hanya untuk buy.
 * - Exit darurat (Rug Shield, kill-switch) TIDAK lewat fungsi ini: jual dulu, catat on-chain sesudahnya.
 */
export function check(
  s: RiskState,
  o: OrderIntent,
  ctx: { healthScore: number; liquidityUsd: number; priceImpactPct?: number; committed: boolean },
  now = Date.now(),
): RiskVerdict {
  const p = PRESETS[s.preset];

  if (!ctx.committed) return { ok: false, reason: "tidak ada commit on-chain yang sukses" };
  if (o.side === "sell") return { ok: true, order: o };

  if (now - s.startedAt < GLOBAL_RULES.restartCooldownMs) return { ok: false, reason: "cooldown 2 menit setelah restart" };
  if (s.blacklist.has(o.mint)) return { ok: false, reason: "token pernah di-rescue Rug Shield (daftar hitam)" };
  if (s.halted) return { ok: false, reason: "agent halt" };
  if (drawdownPct(s) >= p.maxDrawdownPct) return { ok: false, reason: `drawdown ≥ ${p.maxDrawdownPct}%` };
  if (s.tradesToday >= p.maxTradesPerDay) return { ok: false, reason: "batas trade harian" };
  if (ctx.healthScore < p.minHealthScore) return { ok: false, reason: `skor ${ctx.healthScore} < ${p.minHealthScore}` };
  if (ctx.liquidityUsd < p.minLiquidityUsd) return { ok: false, reason: "likuiditas di bawah minimum preset" };
  if ((ctx.priceImpactPct ?? 0) > GLOBAL_RULES.maxPriceImpactPct) return { ok: false, reason: "price impact > 2%" };

  const failedAt = s.failedSwaps.get(o.mint);
  if (failedAt && now - failedAt < GLOBAL_RULES.failedSwapCooldownMs) return { ok: false, reason: "cooldown 30 menit setelah swap gagal" };

  if (!s.positions.has(o.mint) && s.positions.size >= p.maxConcurrentTokens)
    return { ok: false, reason: "jumlah token dipegang sudah maksimum" };

  const maxPos = (s.equityUsd * p.maxPositionPct) / 100;
  const existing = s.positions.get(o.mint)?.costUsd ?? 0;
  const room = maxPos - existing;
  if (room <= 1) return { ok: false, reason: "ukuran posisi maksimum tercapai" };
  if (o.sizeUsd > room) return { ok: true, order: { ...o, sizeUsd: room }, note: "diperkecil ke batas posisi" };
  return { ok: true, order: o };
}
