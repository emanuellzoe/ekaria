import type { HealthFactors, PoolSnapshot } from "@ekaria/shared";

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Factor weights; they sum to 100. Tuned after replay. */
export const WEIGHTS: Record<keyof HealthFactors, number> = {
  liquidity: 30,
  volumeRatio: 20,
  age: 20,
  volatility: 15,
  flow: 15,
};

/**
 * Each factor is normalized to 0..1.
 * - liquidity: log-scale, $10k → 0, $1M → 1
 * - volumeRatio: vol24h/liquidity is healthy at 0.3–3; too low = dead, too high = wash trading/pump
 * - age: 0 hours → 0, ≥ 7 days → 1
 * - volatility: |Δ24h| 0% → 1, ≥ 80% → 0
 * - flow: keseimbangan buy vs sell; sell-dominan dihukum keras
 */
export function computeFactors(p: PoolSnapshot, now = Date.now()): HealthFactors {
  const liquidity = clamp((Math.log10(Math.max(p.liquidityUsd, 1)) - 4) / 2);

  const ratio = p.liquidityUsd > 0 ? p.volume24hUsd / p.liquidityUsd : 0;
  const volumeRatio =
    ratio < 0.3 ? clamp(ratio / 0.3) : ratio <= 3 ? 1 : clamp(1 - (ratio - 3) / 12);

  const ageHours = p.createdAt ? (now - Date.parse(p.createdAt)) / 3_600_000 : 0;
  const age = clamp(ageHours / (24 * 7));

  const volatility = clamp(1 - Math.abs(p.priceChange24hPct) / 80);

  const total = p.buys24h + p.sells24h;
  const sellShare = total > 0 ? p.sells24h / total : 0.5;
  const flow = total < 50 ? 0.3 : clamp(1 - Math.max(0, sellShare - 0.5) * 2.5);

  return { liquidity, volumeRatio, age, volatility, flow };
}

export function scoreFromFactors(f: HealthFactors): number {
  let s = 0;
  for (const k of Object.keys(WEIGHTS) as (keyof HealthFactors)[]) s += f[k] * WEIGHTS[k];
  return Math.round(s);
}

export function deterministicReason(p: PoolSnapshot, f: HealthFactors, score: number): string {
  const weakest = (Object.entries(f) as [keyof HealthFactors, number][]).sort((a, b) => a[1] - b[1])[0]!;
  const label: Record<keyof HealthFactors, string> = {
    liquidity: `liquidity $${Math.round(p.liquidityUsd).toLocaleString("en-US")}`,
    volumeRatio: "volume/liquidity ratio",
    age: "pool age",
    volatility: `24h volatility ${p.priceChange24hPct.toFixed(1)}%`,
    flow: "buy/sell balance",
  };
  return score >= 60
    ? `Score ${score}. Weakest factor: ${label[weakest[0]]}.` // whether it is traded depends on the preset minimum (safe: 75)
    : `Score ${score}: rejected, mainly because of ${label[weakest[0]]}.`;
}
