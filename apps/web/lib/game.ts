import { Connection, PublicKey } from "@solana/web3.js";
import { CANDLE_SEC, type ForecastCandle } from "@ekaria/shared";
import { agentPda, chainConfigured } from "./chain";

const RPC = process.env.NEXT_PUBLIC_SOLANA_RPC ?? "https://api.devnet.solana.com";
const AUTHORITY = process.env.NEXT_PUBLIC_AGENT_AUTHORITY ?? "";
/** CoinGecko's on-chain API (GeckoTerminal), free tier: no key, callable from the browser. */
const GT = "https://api.geckoterminal.com/api/v2/networks/solana";
const MEMO_RE = /^Program log: Memo \(len \d+\): (".*")$/;
const PREFIX = "ekaria:fc:";

/** A forecast the agent published on Solana, inside its commit transaction. */
export interface LiveForecast {
  seq: number;
  pool: string;
  name: string;
  model: string;
  /** Regime the agent acted on when it made the call. */
  regime: string | null;
  /** Open time of the first predicted candle (unix seconds). */
  t0: number;
  candles: ForecastCandle[];
  sig: string;
  /** When the transaction landed on Solana (unix seconds). */
  postedAt: number;
}

/**
 * Newest forecast memo from the agent's recent transactions. Only transactions paid and signed by the
 * agent's operator wallet count: anyone can mention the agent account in a transaction with a fake memo.
 */
export async function latestForecast(): Promise<LiveForecast | null> {
  if (!chainConfigured()) return null;
  const conn = new Connection(RPC, "confirmed");
  const sigs = await conn.getSignaturesForAddress(agentPda(), { limit: 12 });
  for (const s of sigs) {
    if (s.err) continue;
    const tx = await conn.getTransaction(s.signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (!tx || tx.meta?.err) continue;
    const payer = tx.transaction.message.getAccountKeys().get(0);
    if (!payer || !payer.equals(new PublicKey(AUTHORITY))) continue;
    for (const line of tx.meta?.logMessages ?? []) {
      const m = line.match(MEMO_RE);
      if (!m) continue;
      const text = JSON.parse(m[1]!) as string;
      if (!text.startsWith(PREFIX)) continue;
      const f = JSON.parse(text.slice(PREFIX.length)) as { s: number; p: string; n: string; t: number; m: string; r?: string | null; c: number[][] };
      return {
        seq: f.s,
        pool: f.p,
        name: f.n,
        model: f.m,
        regime: f.r ?? null,
        t0: f.t,
        candles: f.c.map(([o, h, l, c], i) => ({ t: f.t + i * CANDLE_SEC, o: o!, h: h!, l: l!, c: c! })),
        sig: s.signature,
        postedAt: tx.blockTime ?? s.blockTime ?? 0,
      };
    }
  }
  return null;
}

const cache = new Map<string, { at: number; data: Promise<ForecastCandle[]> }>();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function loadCandles(pool: string, limit: number): Promise<ForecastCandle[]> {
  let last: unknown;
  // The free API rate-limits bursts (a 429 shows up in the browser as "Failed to fetch"), so back off and retry.
  for (const delay of [0, 1500, 4000, 8000]) {
    if (delay) await wait(delay);
    try {
      const res = await fetch(`${GT}/pools/${pool}/ohlcv/minute?aggregate=5&limit=${limit}&currency=usd`, {
        headers: { accept: "application/json" },
      });
      if (!res.ok) throw new Error(`CoinGecko on-chain API ${res.status}`);
      const j = (await res.json()) as { data: { attributes: { ohlcv_list: number[][] } } };
      return j.data.attributes.ohlcv_list
        .map(([t, o, h, l, c]) => ({ t: t!, o: o!, h: h!, l: l!, c: c! }))
        .sort((a, b) => a.t - b.t);
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`candle data is busy right now, try again in a minute (${String(last)})`);
}

/** 5-minute candles for a pool, oldest first. The last one may still be forming. Cached for 20 s. */
export function fetchCandles(pool: string, limit = 60): Promise<ForecastCandle[]> {
  const key = `${pool}:${limit}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 20_000) return hit.data;
  const data = loadCandles(pool, limit);
  cache.set(key, { at: Date.now(), data });
  data.catch(() => cache.delete(key));
  return data;
}

export type Tally = { played: number; you: number; agent: number; ties: number };
const TALLY_KEY = "ekaria:tally";

export function readTally(): Tally {
  try {
    return { played: 0, you: 0, agent: 0, ties: 0, ...JSON.parse(localStorage.getItem(TALLY_KEY) ?? "{}") };
  } catch {
    return { played: 0, you: 0, agent: 0, ties: 0 };
  }
}

export function addToTally(you: number, agent: number): Tally {
  const t = readTally();
  t.played++;
  if (you > agent) t.you++;
  else if (agent > you) t.agent++;
  else t.ties++;
  localStorage.setItem(TALLY_KEY, JSON.stringify(t));
  return t;
}

/** A flat starting guess at the last price, with small wicks, for the player to drag. */
export function flatGuess(lastClose: number, t0: number, n = 3): ForecastCandle[] {
  return Array.from({ length: n }, (_, i) => ({
    t: t0 + i * CANDLE_SEC,
    o: lastClose,
    h: lastClose * 1.002,
    l: lastClose * 0.998,
    c: lastClose,
  }));
}

/** One past live call, scored against what the candles actually did. */
export interface PastCall {
  seq: number;
  name: string;
  sig: string | null;
  t0: number;
  score: number;
  regime: string | null;
}

/**
 * The agent's track record on its latest calls whose candles have all closed. Each call comes from a committed
 * decision (a receipt on Solana), so the record can't be cherry-picked after the fact.
 */
export async function agentRecord(
  rows: { seq: number; commitSig: string | null; decision: import("@ekaria/shared").Decision }[],
  names: Map<string, string>,
  max = 6,
): Promise<PastCall[]> {
  const { similarity } = await import("@ekaria/shared");
  const nowS = Math.floor(Date.now() / 1000);
  const calls = rows
    .filter((r) => r.decision.forecast?.candles.length)
    .filter((r) => r.decision.forecast!.candles.at(-1)!.t + CANDLE_SEC + 60 <= nowS)
    .slice(0, max);
  const byPool = new Map<string, ForecastCandle[]>();
  for (const pool of new Set(calls.map((c) => c.decision.pool))) {
    try {
      byPool.set(pool, await fetchCandles(pool, 300));
      await wait(800); // stay under the free API's burst limit
    } catch {
      /* skip pools we can't load */
    }
  }
  const out: PastCall[] = [];
  for (const r of calls) {
    const fc = r.decision.forecast!;
    const cs = byPool.get(r.decision.pool);
    if (!cs) continue;
    const actual = fc.candles.map((k) => cs.find((c) => c.t === k.t)).filter(Boolean) as ForecastCandle[];
    if (actual.length !== fc.candles.length) continue;
    out.push({
      seq: r.seq,
      name: names.get(r.decision.token) ?? `${r.decision.token.slice(0, 4)}…`,
      sig: r.commitSig,
      t0: fc.candles[0]!.t,
      score: similarity(fc.candles, actual),
      regime: fc.regime ?? null,
    });
  }
  return out;
}
