// Pull real numbers from the dashboard snapshot into src/data.json and download token logos,
// so the video shows exactly what Ekaria recorded (no made-up figures).
import { readFileSync, writeFileSync, copyFileSync, existsSync } from "node:fs";

const root = new URL("../../../", import.meta.url);
const snap = JSON.parse(readFileSync(new URL("apps/web/public/snapshot.json", root), "utf8"));
const icons = JSON.parse(readFileSync(new URL("apps/web/public/token-icons.json", root), "utf8"));
const out = new URL("../", import.meta.url);

for (const f of ["coingecko-api.svg", "solana-logo.svg", "solana-mark.svg", "coingecko-mark.svg"])
  copyFileSync(new URL(`apps/web/public/brands/${f}`, root), new URL(`public/brand/${f}`, out));
copyFileSync(new URL("apps/web/public/brand/ekaria-mark.svg", root), new URL("public/brand/ekaria-mark.svg", out));

const nameOf = new Map(snap.health.map((h) => [h.mint, h.name]));
const seen = new Set();
const tokens = [];
for (const h of snap.health) {
  const sym = h.name.split(" / ")[0];
  if (!h.name || seen.has(sym) || !icons[h.mint]) continue;
  seen.add(sym);
  tokens.push({ sym, quote: h.name.split(" / ")[1], score: h.score, mint: h.mint, icon: icons[h.mint] });
  if (tokens.length >= 9) break;
}
// a couple of rejected tokens too, so the gate visibly says no
const rejected = snap.health.filter((h) => h.name && h.score < 60 && icons[h.mint]).slice(0, 3)
  .map((h) => ({ sym: h.name.split(" / ")[0], quote: h.name.split(" / ")[1], score: h.score, mint: h.mint, icon: icons[h.mint] }));

// the rescued token too, so the Rug Shield scene shows its logo
const rescued = snap.rescues[0];
if (rescued && icons[rescued.mint] && ![...tokens, ...rejected].some((t) => t.mint === rescued.mint)) {
  const h = snap.health.find((x) => x.mint === rescued.mint);
  rejected.push({ sym: (h?.name ?? "").split(" / ")[0] || rescued.mint.slice(0, 4), quote: "", score: h?.score ?? 0, mint: rescued.mint, icon: icons[rescued.mint], rescueOnly: true });
}

for (const t of [...tokens, ...rejected]) {
  const file = `public/tokens/${t.mint}.img`;
  if (!existsSync(new URL(file, out))) {
    const res = await fetch(t.icon, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (res?.ok) writeFileSync(new URL(file, out), Buffer.from(await res.arrayBuffer()));
  }
  t.icon = existsSync(new URL(file, out)) ? `tokens/${t.mint}.img` : null;
}

const decisions = snap.decisions.slice(0, 4).map((r) => ({
  seq: r.seq,
  hash: r.hash,
  mode: r.decision.mode,
  regime: r.decision.regime,
  token: nameOf.get(r.decision.token) ?? r.decision.token.slice(0, 6),
  health: r.decision.inputs?.health?.score ?? null,
  liquidityUsd: r.decision.inputs?.pool?.liquidityUsd ?? null,
  model: r.decision.model ?? null,
  reason: (r.decision.reason ?? "").split(" | ").pop(),
  commitSig: r.commitSig,
  ts: r.decision.ts ?? null,
}));
const rescue = snap.rescues[0]
  ? { ...snap.rescues[0], token: nameOf.get(snap.rescues[0].mint) ?? snap.rescues[0].mint.slice(0, 6) }
  : null;

const data = {
  generatedAt: snap.generatedAt,
  programId: snap.programId,
  stats: snap.stats,
  tokens,
  rejected,
  decisions,
  rescue,
};
writeFileSync(new URL("src/data.json", out), JSON.stringify(data, null, 2));
console.log(`data.json: ${tokens.length} tokens, ${rejected.length} rejected, ${decisions.length} receipts, rescue: ${!!rescue}`);
