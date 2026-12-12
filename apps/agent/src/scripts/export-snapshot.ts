/**
 * Ekspor semua data publik agent ke apps/web/public/snapshot.json, supaya dashboard bisa
 * di-deploy statis (mis. Vercel) dan tetap bisa diverifikasi saat agent mati.
 *
 * Snapshot tidak perlu dipercaya: Verifier menghitung ulang setiap hash di browser dan
 * mencocokkan seluruh rantai dengan Agent.head di Solana.
 *
 *   pnpm --filter @ekaria/agent snapshot
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { store } from "../db/store.js";

const OUT = fileURLToPath(new URL("../../../web/public/snapshot.json", import.meta.url));
const ALL = 1_000_000;

async function liveStatus() {
  try {
    const res = await fetch(`http://127.0.0.1:${config.API_PORT}/status`, { signal: AbortSignal.timeout(5_000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * Skor token dari versi lama agent menyimpan alasan berbahasa Indonesia. Skor token tidak ikut hash keputusan,
 * jadi untuk website diterjemahkan: kalimat template diterjemahkan persis, kalimat LLM lama diganti ringkasan
 * dari faktor skornya. Database tidak diubah.
 */
const FACTOR_EN: Record<string, string> = {
  liquidity: "liquidity",
  volumeRatio: "volume/liquidity ratio",
  age: "pool age",
  volatility: "24h volatility",
  flow: "buy/sell balance",
};
const LABEL_EN: [RegExp, string][] = [
  [/^likuiditas /, "liquidity "],
  [/^rasio volume\/likuiditas$/, "volume/liquidity ratio"],
  [/^umur pool$/, "pool age"],
  [/^volatilitas 24j /, "24h volatility "],
  [/^keseimbangan buy\/sell$/, "buy/sell balance"],
];
const looksIndonesian = (t: string) => /\b(Skor|lolos|ditolak|likuiditas|yang|dengan|dan|karena|terlemah|volatilitas)\b/.test(t);
const labelEn = (l: string) => LABEL_EN.reduce((acc, [re, en]) => acc.replace(re, en), l);

function englishReason(row: { reason: string; score: number; factors_json: string }): string {
  if (!looksIndonesian(row.reason)) return row.reason;
  const passed = row.reason.match(/^Skor (\d+): lolos\. Titik terlemah (.+)\.$/);
  if (passed) return `Score ${passed[1]}: passed. Weakest factor: ${labelEn(passed[2]!)}.`;
  const rejected = row.reason.match(/^Skor (\d+): ditolak, terutama karena (.+)\.$/);
  if (rejected) return `Score ${rejected[1]}: rejected, mainly because of ${labelEn(rejected[2]!)}.`;
  try {
    const f = JSON.parse(row.factors_json) as Record<string, number>;
    const weakest = Object.entries(f).sort((x, y) => x[1] - y[1])[0]?.[0];
    const verdict = row.score >= 60 ? "passed" : "rejected";
    return `Score ${row.score}: ${verdict}.${weakest ? ` Weakest factor: ${FACTOR_EN[weakest] ?? weakest}.` : ""}`;
  } catch {
    return `Score ${row.score}.`;
  }
}

const decisions = store.decisions(ALL);
const rescues = store.rescues(ALL);
const snapshot = {
  generatedAt: Date.now(),
  runMode: config.RUN_MODE,
  programId: config.LEDGER_PROGRAM_ID,
  status: await liveStatus(),
  stats: { ...store.countDecisions(), tokensScored: store.countHealth(), rescues: rescues.length },
  decisions,
  health: (store.searchHealth("", ALL) as { reason: string; score: number; factors_json: string }[]).map((h) => ({ ...h, reason: englishReason(h) })),
  rescues,
  equity: store.equitySeries(ALL),
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(snapshot));
console.log(
  `snapshot → ${OUT}\n  ${decisions.length} decisions, ${snapshot.health.length} token scores, ${rescues.length} rescues, status ${snapshot.status ? "live" : "unavailable"}`,
);
