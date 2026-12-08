import type { GridParams, Mode, Regime, RegimeSignals, TrendParams } from "@ekaria/shared";

/** Skor sinyal multi-faktor untuk Trend mode, 0..1. */
export function trendScore(s: RegimeSignals): number {
  let score = 0;
  if (s.emaFast > s.emaSlow) score += 0.3;
  if (s.macdHist > 0) score += 0.25;
  if (s.rsi > 50 && s.rsi < 75) score += 0.25;
  if (s.bbPosition > 0.5 && s.bbPosition < 1.05) score += 0.2;
  return score;
}

/** Classifier deterministik: dipakai sebagai fallback dan sebagai batas aman. */
export function classifyRegime(s: RegimeSignals): Regime {
  if (Math.abs(s.volatility24hPct) > 60 || s.globalMcapChange24hPct < -7 || s.rsi > 85 || s.rsi < 15) {
    return "danger";
  }
  const emaGapPct = (Math.abs(s.emaFast - s.emaSlow) / s.emaSlow) * 100;
  const aligned = (s.emaFast > s.emaSlow) === (s.macdHist > 0);
  if (aligned && emaGapPct > 0.8 && trendScore(s) >= 0.55) return "trend";
  return "range";
}

export const regimeToMode = (r: Regime): Mode => (r === "trend" ? "trend" : r === "range" ? "grid" : "halt");

export function defaultTrendParams(entryThreshold: number): TrendParams {
  return { entryThreshold, takeProfitPct: 8, stopLossPct: 4, trailingStopPct: 3 };
}

/**
 * Grid di dalam Bollinger Band. Jarak antar level minimal 2× (biaya swap + slippage).
 * Kalau band terlalu sempit, jumlah level dikurangi; kalau < 6, kembalikan null (tidak layak).
 */
export function defaultGridParams(
  price: number,
  bbWidthPct: number,
  swapCostBps: number,
  slippageBps: number,
): GridParams | null {
  const minSpacingPct = (2 * (swapCostBps + slippageBps)) / 100;
  const width = Math.max(bbWidthPct, minSpacingPct * 6);
  let levels = Math.min(10, Math.floor(width / minSpacingPct));
  if (levels < 6) return null;
  const spacingPct = width / levels;
  return {
    levels,
    lower: price * (1 - width / 200),
    upper: price * (1 + width / 200),
    spacingPct,
  };
}
