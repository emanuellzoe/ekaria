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

const decisions = store.decisions(ALL);
const rescues = store.rescues(ALL);
const snapshot = {
  generatedAt: Date.now(),
  runMode: config.RUN_MODE,
  programId: config.LEDGER_PROGRAM_ID,
  status: await liveStatus(),
  stats: { ...store.countDecisions(), tokensScored: store.countHealth(), rescues: rescues.length },
  decisions,
  health: store.searchHealth("", ALL),
  rescues,
  equity: store.equitySeries(ALL),
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(snapshot));
console.log(
  `snapshot → ${OUT}\n  ${decisions.length} keputusan, ${snapshot.health.length} skor token, ${rescues.length} rescue, status ${snapshot.status ? "live" : "tidak tersedia"}`,
);
