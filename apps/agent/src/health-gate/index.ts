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
 * LLM menulis alasan 1–2 kalimat. Skor TIDAK diubah LLM.
 * Dipanggil hanya untuk token kandidat (hemat biaya), sisanya pakai alasan deterministik.
 */
export async function explain(p: PoolSnapshot, h: HealthResult): Promise<HealthResult> {
  if (!llmEnabled()) return h;
  try {
    const out = await askJson<{ reason: string }>(
      "Kamu analis risiko token Solana. Tulis alasan skor kesehatan dalam 1–2 kalimat Bahasa Indonesia yang lugas. Format jawaban: objek JSON datar dengan satu key \"reason\" berisi 1–2 kalimat yang menyebut minimal satu angka dari data. Jangan menyalin data input.",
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
    if (typeof out.reason !== "string" || !out.reason.trim()) throw new Error("Alasan LLM tidak valid");
    if (!/\d/.test(out.reason)) throw new Error("Alasan LLM tidak menyebut data");
    return { ...h, reason: out.reason.slice(0, 280) };
  } catch (e) {
    log.warn("LLM gagal, pakai alasan deterministik", String(e));
    return h;
  }
}
