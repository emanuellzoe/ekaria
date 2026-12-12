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

  if (!ctx.committed) return { ok: false, reason: "no successful on-chain commit" };
  if (o.side === "sell") return { ok: true, order: o };

  if (now - s.startedAt < GLOBAL_RULES.restartCooldownMs) return { ok: false, reason: "2-minute cooldown after restart" };
  if (s.blacklist.has(o.mint)) return { ok: false, reason: "token was rescued by Rug Shield before (blacklisted)" };
  if (s.halted) return { ok: false, reason: "agent halted" };
  if (drawdownPct(s) >= p.maxDrawdownPct) return { ok: false, reason: `drawdown ≥ ${p.maxDrawdownPct}%` };
  if (s.tradesToday >= p.maxTradesPerDay) return { ok: false, reason: "daily trade limit reached" };
  if (ctx.healthScore < p.minHealthScore) return { ok: false, reason: `health score ${ctx.healthScore} < ${p.minHealthScore}` };
  if (ctx.liquidityUsd < p.minLiquidityUsd) return { ok: false, reason: "liquidity below the preset minimum" };
  if ((ctx.priceImpactPct ?? 0) > GLOBAL_RULES.maxPriceImpactPct) return { ok: false, reason: "price impact > 2%" };

  const failedAt = s.failedSwaps.get(o.mint);
  if (failedAt && now - failedAt < GLOBAL_RULES.failedSwapCooldownMs) return { ok: false, reason: "30-minute cooldown after a failed swap" };

  if (!s.positions.has(o.mint) && s.positions.size >= p.maxConcurrentTokens)
    return { ok: false, reason: "maximum number of held tokens reached" };

  const maxPos = (s.equityUsd * p.maxPositionPct) / 100;
  const existing = s.positions.get(o.mint)?.costUsd ?? 0;
  const room = maxPos - existing;
  if (room <= 1) return { ok: false, reason: "maximum position size reached" };
  if (o.sizeUsd > room) return { ok: true, order: { ...o, sizeUsd: room }, note: "reduced to the position size limit" };
  return { ok: true, order: o };
}
