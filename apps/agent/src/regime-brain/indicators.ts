import type { Candle, RegimeSignals } from "@ekaria/shared";
import { BollingerBands, EMA, MACD, RSI } from "technicalindicators";

const last = <T>(xs: T[]): T | undefined => xs[xs.length - 1];

export function computeSignals(
  candles: Candle[],
  volatility24hPct: number,
  globalMcapChange24hPct: number,
): RegimeSignals | null {
  const closes = candles.map((c) => c.c);
  if (closes.length < 35) return null; // butuh cukup data untuk MACD 26 + signal 9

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
