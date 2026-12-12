import type { Candle } from "./types.js";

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
  candles: ForecastCandle[];
}

export const FORECAST_MODEL = "ekaria-momentum-v1";
export const CANDLE_SEC = 300;
export const FORECAST_LEN = 3;

const sig = (n: number) => Number(n.toPrecision(6));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * Deterministic forecast of the next `n` 5-minute candles, starting with the first candle that opens
 * after `nowSec`. Momentum from recent returns, pulled back toward the 20-candle mean, with the
 * recent average candle range as the wick size. Kept simple on purpose: it is a baseline a human
 * can beat, and anyone can recompute it.
 */
export function forecastNext(history: Candle[], nowSec: number, n = FORECAST_LEN): ForecastCandle[] | null {
  const closed = history.filter((c) => c.t + CANDLE_SEC <= nowSec).slice(-40);
  if (closed.length < 21) return null;
  const closes = closed.map((c) => c.c);
  const last = history.at(-1)!.c; // latest price, including the forming candle

  const rets = closes.slice(-7).map((c, i, a) => (i === 0 ? 0 : (c - a[i - 1]!) / a[i - 1]!)).slice(1);
  const sma20 = mean(closes.slice(-20));
  const momentum = mean(rets);
  const reversion = (sma20 - last) / last;
  const step = Math.max(-0.03, Math.min(0.03, 0.6 * momentum + 0.15 * reversion));
  const range = Math.min(0.08, mean(closed.slice(-12).map((c) => (c.h - c.l) / c.c)));

  const firstT = (Math.floor(nowSec / CANDLE_SEC) + 1) * CANDLE_SEC;
  const out: ForecastCandle[] = [];
  let open = last;
  for (let i = 0; i < n; i++) {
    const close = open * (1 + step * Math.pow(0.7, i));
    const wick = (range / 2) * Math.max(open, close);
    out.push({
      t: firstT + i * CANDLE_SEC,
      o: sig(open),
      h: sig(Math.max(open, close) + wick * 0.6),
      l: sig(Math.min(open, close) - wick * 0.6),
      c: sig(close),
    });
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
