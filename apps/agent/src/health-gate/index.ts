import { GLOBAL_RULES, type HealthResult, type PoolSnapshot } from "@ekaria/shared";
import { askJson, llmEnabled } from "../llm.js";
import { logger } from "../log.js";
import { computeFactors, deterministicReason, scoreFromFactors } from "./score.js";

const log = logger("health-gate");

export function scorePool(p: PoolSnapshot): HealthResult {
  const factors = computeFactors(p);
  const score = scoreFromFactors(factors);
  return {
    mint: p.baseMint,
    pool: p.address,
    score,
    factors,
    reason: deterministicReason(p, factors, score),
    updatedAt: Date.now(),
  };
}

export const isRejected = (h: HealthResult) => h.score < GLOBAL_RULES.rejectBelowScore;

/**
 * The LLM writes a one-sentence English reason (shown on the website). The LLM does NOT change the score.
 * Called only for candidate tokens (cheaper); the rest use the deterministic reason.
 */
export async function explain(p: PoolSnapshot, h: HealthResult): Promise<HealthResult> {
  if (!llmEnabled()) return h;
  try {
    const out = await askJson<{ reason: string }>(
      [
        "You are a risk analyst for Solana tokens.",
        "Write a short English sentence (10 to 30 words) that explains why the token got its health score.",
        "Mention at least one concrete number from the data, such as liquidity, volume or the 24h price change.",
        'Return a flat JSON object whose only key is "reason" and whose value is that sentence as a string (not a number).',
      ].join(" "),
      JSON.stringify({
        token: p.name,
        score: h.score,
        factors: h.factors,
        liquidityUsd: p.liquidityUsd,
        volume24hUsd: p.volume24hUsd,
        priceChange24hPct: p.priceChange24hPct,
        buys24h: p.buys24h,
        sells24h: p.sells24h,
        createdAt: p.createdAt,
      }),
      200,
    );
    if (typeof out.reason !== "string" || !out.reason.trim()) throw new Error("invalid LLM reason");
    if (!/\d/.test(out.reason)) throw new Error("LLM reason cites no data");
    return { ...h, reason: out.reason.slice(0, 280) };
  } catch (e) {
    log.warn("LLM failed, using deterministic reason", String(e));
    return h;
  }
}
