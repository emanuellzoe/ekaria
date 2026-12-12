/**
 * Connectivity check: pull Solana pools and OHLCV from CoinGecko and get a Jupiter quote.
 * Run from the repo root: pnpm day1
 */
import { USDC_MINT } from "@ekaria/shared";
import * as cg from "../market-data/coingecko.js";
import { quote } from "../executor/jupiter.js";
import { scorePool } from "../health-gate/index.js";
import { config } from "../config.js";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const ok = (m: string) => console.log(`  ✅ ${m}`);
const fail = (m: string, e: unknown) => console.log(`  ❌ ${m}: ${String(e)}`);

async function main() {
  console.log(`CoinGecko plan=${config.COINGECKO_PLAN} key=${config.COINGECKO_API_KEY ? "set" : "MISSING"}\n`);

  console.log("1. Solana pools");
  let poolAddr = "";
  try {
    const pools = await cg.trendingPools();
    ok(`trending_pools: ${pools.length} pool`);
    const p = pools[0]!;
    poolAddr = p.address;
    const h = scorePool(p);
    console.log(`     example: ${p.name} liq=$${Math.round(p.liquidityUsd)} vol24=$${Math.round(p.volume24hUsd)} score=${h.score}`);
    console.log(`     ${h.reason}`);
  } catch (e) {
    fail("trending_pools", e);
  }
  try {
    ok(`new_pools: ${(await cg.newPools()).length} pool`);
  } catch (e) {
    fail("new_pools", e);
  }
  try {
    ok(`search 'bonk': ${(await cg.searchPools("bonk")).length} pool`);
  } catch (e) {
    fail("search/pools", e);
  }

  console.log("2. OHLCV + trades");
  if (poolAddr) {
    try {
      const c = await cg.ohlcv(poolAddr, "minute", 5, 100);
      ok(`ohlcv 5m: ${c.length} candles, last close=${c.at(-1)?.c}`);
    } catch (e) {
      fail("ohlcv", e);
    }
    try {
      ok(`trades: ${(await cg.trades(poolAddr)).length} trade`);
    } catch (e) {
      fail("trades", e);
    }
  }

  console.log("3. Global");
  try {
    const g = await cg.globalMarket();
    ok(`mcap Δ24h=${g.mcapChange24hPct.toFixed(2)}% · BTC dom=${g.btcDominance.toFixed(1)}%`);
  } catch (e) {
    fail("/global", e);
  }

  console.log("4. Jupiter");
  try {
    const q = await quote(USDC_MINT, SOL_MINT, 10_000_000n, 100); // 10 USDC
    ok(`quote 10 USDC → ${(Number(q.outAmount) / 1e9).toFixed(5)} SOL, impact=${q.priceImpactPct}`);
  } catch (e) {
    fail("jupiter quote", e);
  }
}

main();
