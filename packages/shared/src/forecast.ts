import { classifyRegime, computeSignals } from "./regime.js";
import type { Candle, Regime, RegimeSignals } from "./types.js";

/** One predicted (or actual) 5-minute candle. `t` = candle open time, unix seconds. */
export interface ForecastCandle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

/** The agent's call on the next candles, committed inside the decision before they form. */
export interface Forecast {
  model: string;
  timeframeSec: number;
  /** Regime the agent acted on when it made the call. */
  regime?: Regime;
  candles: ForecastCandle[];
}

export const FORECAST_MODEL = "ekaria-regime-v2";
export const CANDLE_SEC = 300;
export const FORECAST_LEN = 3;
/** Players get at least this long to draw before the first predicted candle opens. */
export const MIN_LEAD_SEC = 240;

const sig = (n: number) => Number(n.toPrecision(6));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** What the agent saw and decided this cycle. Without it, the signals are recomputed from the candles. */
export interface ForecastContext {
  regime: Regime;
  signals: RegimeSignals;
}

/**
 * The agent's read of the next `n` 5-minute candles, derived from the same Regime Brain it trades with,
 * starting with the first candle that opens at least `minLeadSec` after `nowSec`:
 * - trend: continue in the direction of EMA 9/21 and MACD, sized by the EMA gap;
 * - range: drift back toward the Bollinger middle (the agent is running a grid there);
 * - danger: RSI extremes snap back, otherwise lean down with wider wicks (the agent has halted).
 * Deterministic, no LLM, so anyone can recompute it.
 */
export function forecastNext(
  history: Candle[],
  nowSec: number,
  ctx?: ForecastContext | null,
  n = FORECAST_LEN,
  minLeadSec = 0,
): ForecastCandle[] | null {
  const closed = history.filter((c) => c.t + CANDLE_SEC <= nowSec);
  if (closed.length < 21 || !history.length) return null;
  const signals = ctx?.signals ?? computeSignals(history, 0, 0);
  if (!signals) return null;
  const regime = ctx?.regime ?? classifyRegime(signals);
  const last = history.at(-1)!.c; // latest price, including the forming candle
  const r = clamp(mean(closed.slice(-12).map((c) => (c.h - c.l) / c.c)), 0.0005, 0.08); // typical candle range

  let step: number;
  let decay: number;
  let wickMul = 0.6;
  if (regime === "trend") {
    const dir = signals.emaFast >= signals.emaSlow ? 1 : -1;
    const gap = Math.abs(signals.emaFast - signals.emaSlow) / signals.emaSlow;
    step = dir * clamp(gap * 0.5, 0.35 * r, 1.2 * r);
    decay = 0.85;
  } else if (regime === "range") {
    step = clamp(-(signals.bbPosition - 0.5) * (signals.bbWidthPct / 100) * 0.35, -r, r);
    decay = 0.6;
  } else {
    step = signals.rsi > 85 ? -0.8 * r : signals.rsi < 15 ? 0.6 * r : -0.4 * r;
    decay = 0.8;
    wickMul = 0.9;
  }

  const firstT = Math.ceil((nowSec + Math.max(1, minLeadSec)) / CANDLE_SEC) * CANDLE_SEC;
  const out: ForecastCandle[] = [];
  let open = last;
  for (let i = 0; i < n; i++) {
    const close = open * (1 + step * Math.pow(decay, i));
    const wick = (r / 2) * Math.max(open, close) * wickMul;
    out.push({ t: firstT + i * CANDLE_SEC, o: sig(open), h: sig(Math.max(open, close) + wick), l: sig(Math.min(open, close) - wick), c: sig(close) });
    open = close;
  }
  return out;
}

/**
 * Similarity 0–100 between a guessed and an actual candle series (same length).
 * Per candle: 40 points for the right direction, 60 for how close O/H/L/C are, measured
 * against the actual candles' typical range so quiet and wild tokens score fairly.
 */
export function similarity(guess: ForecastCandle[], actual: ForecastCandle[]): number {
  if (!guess.length || guess.length !== actual.length) return 0;
  const base = actual[0]!.o || 1;
  const tol = Math.max(mean(actual.map((a) => (a.h - a.l) / base)), 0.002) * 2;
  const per = guess.map((g, i) => {
    const a = actual[i]!;
    const dir = Math.sign(g.c - g.o) === Math.sign(a.c - a.o) ? 40 : 0;
    const err = mean([g.o - a.o, g.h - a.h, g.l - a.l, g.c - a.c].map((d) => Math.abs(d) / base));
    return dir + 60 * Math.max(0, 1 - err / tol);
  });
  return Math.round(mean(per));
}
