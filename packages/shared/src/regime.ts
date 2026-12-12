import { BollingerBands, EMA, MACD, RSI } from "technicalindicators";
import type { Candle, Regime, RegimeSignals } from "./types.js";

const last = <T>(xs: T[]): T | undefined => xs[xs.length - 1];

/**
 * Technical signals the Regime Brain reads. Shared so the agent and the web game compute exactly the same numbers.
 */
export function computeSignals(
  candles: Pick<Candle, "c">[],
  volatility24hPct: number,
  globalMcapChange24hPct: number,
): RegimeSignals | null {
  const closes = candles.map((c) => c.c);
  if (closes.length < 35) return null; // needs enough data for MACD 26 + signal 9

  const emaFast = last(EMA.calculate({ period: 9, values: closes }))!;
  const emaSlow = last(EMA.calculate({ period: 21, values: closes }))!;
  const macd = last(
    MACD.calculate({
      values: closes,
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9,
      SimpleMAOscillator: false,
      SimpleMASignal: false,
    }),
  );
  const rsi = last(RSI.calculate({ period: 14, values: closes }))!;
  const bb = last(BollingerBands.calculate({ period: 20, stdDev: 2, values: closes }))!;
  const price = last(closes)!;
  const width = bb.upper - bb.lower;

  return {
    emaFast,
    emaSlow,
    macdHist: macd?.histogram ?? 0,
    rsi,
    bbPosition: width > 0 ? (price - bb.lower) / width : 0.5,
    bbWidthPct: bb.middle > 0 ? (width / bb.middle) * 100 : 0,
    volatility24hPct,
    globalMcapChange24hPct,
  };
}

/** Multi-factor signal score for Trend mode, 0..1. */
export function trendScore(s: RegimeSignals): number {
  let score = 0;
  if (s.emaFast > s.emaSlow) score += 0.3;
  if (s.macdHist > 0) score += 0.25;
  if (s.rsi > 50 && s.rsi < 75) score += 0.25;
  if (s.bbPosition > 0.5 && s.bbPosition < 1.05) score += 0.2;
  return score;
}

/** Deterministic classifier: used as the fallback and as a safety bound. */
export function classifyRegime(s: RegimeSignals): Regime {
  if (Math.abs(s.volatility24hPct) > 60 || s.globalMcapChange24hPct < -7 || s.rsi > 85 || s.rsi < 15) {
    return "danger";
  }
  const emaGapPct = (Math.abs(s.emaFast - s.emaSlow) / s.emaSlow) * 100;
  const aligned = (s.emaFast > s.emaSlow) === (s.macdHist > 0);
  if (aligned && emaGapPct > 0.8 && trendScore(s) >= 0.55) return "trend";
  return "range";
}
