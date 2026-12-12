import type { GridParams, Mode, Regime, TrendParams } from "@ekaria/shared";

// trendScore and classifyRegime live in @ekaria/shared (the web game uses them too).
export { classifyRegime, trendScore } from "@ekaria/shared";

export const regimeToMode = (r: Regime): Mode => (r === "trend" ? "trend" : r === "range" ? "grid" : "halt");

export function defaultTrendParams(entryThreshold: number): TrendParams {
  return { entryThreshold, takeProfitPct: 8, stopLossPct: 4, trailingStopPct: 3 };
}

/**
 * Grid inside the Bollinger Band. Level spacing is at least 2× (swap cost + slippage).
 * If the band is too narrow, fewer levels are used; below 6, return null (not viable).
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
