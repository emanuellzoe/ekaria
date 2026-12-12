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

/** 5-minute candles for a pool, oldest first. The last one may still be forming. */
export async function fetchCandles(pool: string, limit = 60): Promise<ForecastCandle[]> {
  const res = await fetch(`${GT}/pools/${pool}/ohlcv/minute?aggregate=5&limit=${limit}&currency=usd`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`CoinGecko on-chain API ${res.status}`);
  const j = (await res.json()) as { data: { attributes: { ohlcv_list: number[][] } } };
  return j.data.attributes.ohlcv_list
    .map(([t, o, h, l, c]) => ({ t: t!, o: o!, h: h!, l: l!, c: c! }))
    .sort((a, b) => a.t - b.t);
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
