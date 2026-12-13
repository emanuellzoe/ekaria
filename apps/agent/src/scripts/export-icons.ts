/**
 * Look up token logos for the best-scored tokens in snapshot.json and write
 * apps/web/public/token-icons.json ({ [mint]: imageUrl }). Uses CoinGecko's public on-chain API
 * (GeckoTerminal), 30 tokens per request. Tokens without a logo are skipped; the UI falls back to a letter.
 *
 *   pnpm --filter @ekaria/agent icons
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SNAP = fileURLToPath(new URL("../../../web/public/snapshot.json", import.meta.url));
const OUT = fileURLToPath(new URL("../../../web/public/token-icons.json", import.meta.url));
const TOP = 500; // the token table on /tokens lists the 500 best-scored pools

const snap = JSON.parse(readFileSync(SNAP, "utf8")) as { health: { mint: string; name: string; score: number }[] };
const mints = [...new Set(snap.health.filter((h) => h.name).sort((a, b) => b.score - a.score).slice(0, TOP).map((h) => h.mint))];

const icons: Record<string, string> = {};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < mints.length; i += 30) {
  const batch = mints.slice(i, i + 30).join(",");
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/${batch}`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 429) {
      await sleep(15_000 * (attempt + 1)); // public API rate limit: back off and retry
      continue;
    }
    if (!res.ok) {
      console.warn(`icons: batch ${i / 30} → HTTP ${res.status}`);
      break;
    }
    const body = (await res.json()) as { data: { attributes: { address: string; image_url: string | null } }[] };
    for (const t of body.data) {
      const url = t.attributes.image_url;
      if (url && url.startsWith("https://") && !url.includes("missing")) icons[t.attributes.address] = url;
    }
    break;
  }
  await sleep(4_000);
}

writeFileSync(OUT, JSON.stringify(icons));
console.log(`token icons → ${OUT}\n  ${Object.keys(icons).length} of ${mints.length} tokens have a logo`);
