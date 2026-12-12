import type { Candle, PoolSnapshot } from "@ekaria/shared";
import { config } from "../config.js";
import { logger } from "../log.js";

const log = logger("coingecko");

const BASE =
  config.COINGECKO_PLAN === "pro"
    ? "https://pro-api.coingecko.com/api/v3"
    : "https://api.coingecko.com/api/v3";
const KEY_HEADER = config.COINGECKO_PLAN === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";
const NETWORK = "solana";

// ---- simple TTL cache to stay within the rate limit ----
const cache = new Map<string, { at: number; data: unknown }>();

async function cg<T>(path: string, ttlMs = 30_000): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttlMs) return hit.data as T;

  const res = await fetch(`${BASE}${path}`, {
    headers: { accept: "application/json", [KEY_HEADER]: config.COINGECKO_API_KEY },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`CoinGecko ${res.status} ${path}: ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as T;
  cache.set(path, { at: Date.now(), data });
  return data;
}

// ---- tipe mentah respons on-chain (JSON:API) ----
interface RawPool {
  id: string;
  attributes: {
    address: string;
    name: string;
    base_token_price_usd: string | null;
    reserve_in_usd: string | null;
    pool_created_at: string | null;
    volume_usd?: { h24?: string };
    price_change_percentage?: { h24?: string };
    transactions?: Record<string, { buys: number; sells: number }>;
  };
  relationships?: {
    base_token?: { data?: { id: string } };
    quote_token?: { data?: { id: string } };
  };
}

const stripNetwork = (id?: string) => (id ?? "").replace(/^solana_/, "");
const num = (v: string | null | undefined) => (v == null ? 0 : Number(v) || 0);

function normalizePool(p: RawPool): PoolSnapshot {
  const a = p.attributes;
  return {
    address: a.address,
    name: a.name,
    baseMint: stripNetwork(p.relationships?.base_token?.data?.id),
    quoteMint: stripNetwork(p.relationships?.quote_token?.data?.id),
    priceUsd: num(a.base_token_price_usd),
    liquidityUsd: num(a.reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    priceChange24hPct: num(a.price_change_percentage?.h24),
    createdAt: a.pool_created_at,
    buys24h: a.transactions?.h24?.buys ?? 0,
    sells24h: a.transactions?.h24?.sells ?? 0,
    buys5m: a.transactions?.m5?.buys ?? 0,
    sells5m: a.transactions?.m5?.sells ?? 0,
    fetchedAt: Date.now(),
  };
}

export async function trendingPools(page = 1): Promise<PoolSnapshot[]> {
  const r = await cg<{ data: RawPool[] }>(`/onchain/networks/${NETWORK}/trending_pools?page=${page}`);
  return r.data.map(normalizePool);
}

export async function newPools(page = 1): Promise<PoolSnapshot[]> {
  const r = await cg<{ data: RawPool[] }>(`/onchain/networks/${NETWORK}/new_pools?page=${page}`);
  return r.data.map(normalizePool);
}

export async function topPools(page = 1): Promise<PoolSnapshot[]> {
  const r = await cg<{ data: RawPool[] }>(`/onchain/networks/${NETWORK}/pools?page=${page}`);
  return r.data.map(normalizePool);
}

export async function searchPools(query: string): Promise<PoolSnapshot[]> {
  const q = encodeURIComponent(query);
  const r = await cg<{ data: RawPool[] }>(`/onchain/search/pools?query=${q}&network=${NETWORK}`);
  return r.data.map(normalizePool);
}

/** One pool, uncached (used by Rug Shield). */
export async function pool(address: string): Promise<PoolSnapshot> {
  const r = await cg<{ data: RawPool }>(`/onchain/networks/${NETWORK}/pools/${address}`, 0);
  return normalizePool(r.data);
}

export type Timeframe = "minute" | "hour" | "day";

export async function ohlcv(
  address: string,
  timeframe: Timeframe = "minute",
  aggregate = 5,
  limit = 200,
): Promise<Candle[]> {
  const r = await cg<{ data: { attributes: { ohlcv_list: number[][] } } }>(
    `/onchain/networks/${NETWORK}/pools/${address}/ohlcv/${timeframe}?aggregate=${aggregate}&limit=${limit}&currency=usd`,
    60_000,
  );
  // CoinGecko returns newest first; reverse to chronological order.
  return r.data.attributes.ohlcv_list
    .map(([t, o, h, l, c, v]) => ({ t: t!, o: o!, h: h!, l: l!, c: c!, v: v! }))
    .sort((a, b) => a.t - b.t);
}

export interface Trade {
  kind: "buy" | "sell";
  volumeUsd: number;
  timestamp: number;
}

export async function trades(address: string): Promise<Trade[]> {
  const r = await cg<{
    data: { attributes: { kind: "buy" | "sell"; volume_in_usd: string; block_timestamp: string } }[];
  }>(`/onchain/networks/${NETWORK}/pools/${address}/trades`, 15_000);
  return r.data.map((t) => ({
    kind: t.attributes.kind,
    volumeUsd: num(t.attributes.volume_in_usd),
    timestamp: Date.parse(t.attributes.block_timestamp),
  }));
}

export interface GlobalMarket {
  mcapChange24hPct: number;
  btcDominance: number;
}

export async function globalMarket(): Promise<GlobalMarket> {
  const r = await cg<{
    data: { market_cap_change_percentage_24h_usd: number; market_cap_percentage: { btc: number } };
  }>(`/global`, 5 * 60_000);
  return {
    mcapChange24hPct: r.data.market_cap_change_percentage_24h_usd,
    btcDominance: r.data.market_cap_percentage.btc,
  };
}

/** Collect unique candidate pools from trending + new + top. */
export async function candidatePools(pages = 3): Promise<PoolSnapshot[]> {
  const seen = new Map<string, PoolSnapshot>();
  const jobs: Promise<PoolSnapshot[]>[] = [];
  for (let p = 1; p <= pages; p++) jobs.push(trendingPools(p), newPools(p), topPools(p));
  const results = await Promise.allSettled(jobs);
  for (const r of results) {
    if (r.status === "rejected") {
      log.warn("fetch failed", String(r.reason));
      continue;
    }
    for (const p of r.value) seen.set(p.address, p);
  }
  return [...seen.values()];
}
