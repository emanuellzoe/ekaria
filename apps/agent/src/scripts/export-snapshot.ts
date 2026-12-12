/**
 * Export all public agent data to apps/web/public/snapshot.json, so the dashboard can be
 * deployed statically (e.g. Vercel) and still be verified while the agent is offline.
 *
 * The snapshot does not need to be trusted: the Verifier recomputes every hash in the browser and
 * checks the whole chain against Agent.head on Solana.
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
  `snapshot → ${OUT}\n  ${decisions.length} decisions, ${snapshot.health.length} token scores, ${rescues.length} rescues, status ${snapshot.status ? "live" : "unavailable"}`,
);
