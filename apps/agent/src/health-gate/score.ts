import type { HealthFactors, PoolSnapshot } from "@ekaria/shared";

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Bobot faktor; jumlah = 100. Disetel ulang setelah replay. */
export const WEIGHTS: Record<keyof HealthFactors, number> = {
  liquidity: 30,
  volumeRatio: 20,
  age: 20,
  volatility: 15,
  flow: 15,
};

/**
 * Tiap faktor dinormalisasi ke 0..1.
 * - liquidity: log-scale, $10k → 0, $1M → 1
 * - volumeRatio: vol24h/likuiditas sehat di 0.3–3; terlalu rendah = mati, terlalu tinggi = wash/pump
 * - age: 0 jam → 0, ≥ 7 hari → 1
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
    liquidity: `likuiditas $${Math.round(p.liquidityUsd).toLocaleString("en-US")}`,
    volumeRatio: "rasio volume/likuiditas",
    age: "umur pool",
    volatility: `volatilitas 24j ${p.priceChange24hPct.toFixed(1)}%`,
    flow: "keseimbangan buy/sell",
  };
  return score >= 60
    ? `Skor ${score}: lolos. Titik terlemah ${label[weakest[0]]}.`
    : `Skor ${score}: ditolak, terutama karena ${label[weakest[0]]}.`;
}
