<p align="center">
  <img src="apps/web/public/brand/ekaria-logo-dark.svg" alt="Logo Ekaria" width="120" height="120">
</p>

# Ekaria

**The AI trader that keeps its receipts.** Live: [ekaria.vercel.app](https://ekaria.vercel.app) · Demo video: [2:23 on X](https://x.com/emanuellzoe/status/2132014330115948789)

Every AI agent says "trust me". Ekaria posts a receipt to Solana *before* every move: a hash of the CoinGecko data it saw, its reasoning and the order it is about to place. Each receipt is chained to the previous one, so no decision can later be deleted, edited or reordered without anyone noticing, and anyone can check the whole history in a browser.

Trading long-tail Solana tokens is the stress test: a fast, rug-prone market where a bot's claims are hardest to trust. The agent trades only healthy tokens, switches strategy with market conditions, and exits as soon as pool liquidity is pulled. The ledger itself is open to any wallet, so the same receipts can back any AI agent (see [Receipts for any agent](#receipts-for-any-agent)).

Built for **Long Tail (CoinGecko API × Superteam)**, AI agents track.

**Try to cheat it:** the [Verifier](https://ekaria.vercel.app/verifier) has a *Tamper Lab*. Pick any recorded decision, fake a winning trade or rewrite the AI's reasoning, and watch the hash stop matching what Solana recorded (and every later link in the chain break). Edits never leave your browser.

**Beat the AI:** on [/verifier#play](https://ekaria.vercel.app/verifier#play), draw the next three candles of a Solana token. The agent has already sealed its own call on Solana. Closest to reality wins.

![Ekaria landing: the latest decision receipt printing from Solana](docs/screenshots/landing.png)

| Token Scanner | Agent |
| --- | --- |
| ![Token Scanner: 500 best-scored Solana pools with health scores](docs/screenshots/token-scanner.png) | ![Agent dashboard: decisions, health gate and pipeline](docs/screenshots/agent.png) |
| **Verifier** | **Tamper Lab** |
| ![Verifier: re-hash every receipt and check it against Solana](docs/screenshots/verifier.png) | ![Tamper Lab: edit a real receipt and watch the hash stop matching](docs/screenshots/tamper-lab.png) |
| **Beat the AI** | **Rug Alerts** |
| ![Beat the AI: draw the next three candles against the agent's sealed call](docs/screenshots/beat-the-ai.png) | ![Rug Alerts: emergency exits recorded on Solana](docs/screenshots/rug-alerts.png) |

| Layer | What it does |
| --- | --- |
| **Health Gate** | Scores Solana pools 0–100 from CoinGecko on-chain data (liquidity, volume/liquidity, pool age, volatility, buy/sell flow). Below 60 a token is rejected outright; the default `safe` preset only trades 75 and up (`balanced` 65, `aggressive` 60). The configured LLM writes the reason. |
| **Regime Brain** | Every 5 minutes: EMA 9/21, MACD, RSI, Bollinger and global sentiment → Trend / Grid / Halt. The configured LLM routes; a deterministic classifier takes over on timeout. 30-minute hysteresis. |
| **Proof Layer** | `hash(decision)` is folded into an on-chain hash chain by the `ekaria_ledger` program before any trade, then the outcome is attested. The public Verifier recomputes every hash in the browser and checks the chain. |
| **Rug Shield** | Watches held pools. Liquidity −30% in 5 min, health < 40, or > 80% sells → sell to USDC (≤ 5% slippage) and record a rescue on-chain. Rescued tokens are blacklisted. |

The problem, features, strengths and honest limits are summed up in [`docs/DEMO.md`](docs/DEMO.md), along with the demo video plan.

Decisions that resolve conflicts between these layers (emergency exits, mode switches, long-tail definition, commit policy) are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Receipts for any agent

The `ekaria_ledger` program is permissionless: any wallet can open its own agent account (a PDA derived from that wallet) and use it.

1. `init_agent()`: open a ledger account. No allowlist.
2. `commit_decision(seq, sha256(decision), …)`: post the decision hash **before** acting. Costs only the transaction fee (~0.000005 SOL); on-chain state stays constant-size.
3. `attest_outcome(seq, …)`: record what actually happened.

Anyone can then recompute the chain from the published decision JSON and compare it with the on-chain `head`. Honest status: the extra fields (`mode`, `mint`) are still trading-shaped, but the decision hash can cover any JSON.

## How CoinGecko API is used

CoinGecko on-chain data is the agent's only source of market truth. Every endpoint below is on the `solana` network.

| Endpoint | Used by | For |
| --- | --- | --- |
| `/onchain/networks/solana/trending_pools`, `/new_pools`, `/pools` | Health Gate | Candidate discovery: up to 3 pages each, ~170 pools per cycle |
| `/onchain/networks/solana/pools/{address}` | Health Gate, Rug Shield | Liquidity, 24 h volume, price change, buy/sell counts, pool age |
| `/onchain/networks/solana/pools/{address}/ohlcv/minute?aggregate=5` | Regime Brain | 5-minute candles → EMA 9/21, MACD, RSI, Bollinger width |
| `/onchain/networks/solana/pools/{address}/trades` | Rug Shield | Recent sell pressure on held tokens |
| `/onchain/search/pools` | Token checker | Look up any Solana token by name or address |
| `/global` | Regime Brain | Market-wide sentiment (24 h market-cap change) |

The exact CoinGecko snapshot behind each decision (price, liquidity, volume, buys/sells, fetch time, candles used) is stored inside the decision JSON and hashed, so every number the agent acted on can be traced back to CoinGecko data. The API response header `x-data-attribution` and every page of the web app credit CoinGecko.

## How Solana is used

- **Long-tail Solana tokens** are the market: candidates exclude SOL, stablecoins, LSTs and majors and must have under $2M liquidity.
- **`ekaria_ledger` Anchor program** ([`programs/ekaria_ledger`](programs/ekaria_ledger/src/lib.rs)), deployed on devnet at [`7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc`](https://explorer.solana.com/address/7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc?cluster=devnet):
  - `commit_decision` runs **before** any order. It folds the decision hash into a hash chain on the agent account: `head = sha256(head ‖ seq ‖ decision_hash)`. A commit costs only the transaction fee (no per-decision rent), and no decision can later be deleted, edited or reordered without breaking `head`.
  - `attest_outcome` records the fill (prices, size, PnL, swap signature) once per committed decision.
  - `update_health` publishes token health scores per agent; `record_rescue` / `finalize_rescue` log Rug Shield and kill-switch exits.
- **Verifier** (web): recomputes each decision hash in the browser, reads the `DecisionCommitted` event from the commit transaction, and folds the full history to compare with the on-chain `head`.
- **Beat the AI** (web, [/verifier#play](https://ekaria.vercel.app/verifier#play)): each decision commits the agent's forecast of the next three 5-minute candles, and the same transaction publishes it as a memo. Players draw their own three candles before they form; once they close, both are scored 0–100 against CoinGecko OHLC. Practice rounds replay past candles instantly.
- **Tamper Lab** (web): edit a recorded decision locally and see the recomputed hash and chain diverge from the on-chain record.
- **Jupiter** quotes and swaps (live mode) on Solana mainnet; paper mode simulates fills at live quotes and labels them.
- Security review, threat model and attack tests: [`SECURITY.md`](SECURITY.md), [`tests/ekaria_ledger.ts`](tests/ekaria_ledger.ts).

## Layout

```
packages/shared            types, risk presets, canonical hashing (agent + web)
apps/agent                 Node agent: market-data, health-gate, regime-brain,
                           strategies, risk, executor (Jupiter), proof, rug-shield, api
apps/web                   Next.js: Overview, Token checker, Rug Shield feed, Verifier, Console
programs/ekaria_ledger   Anchor program (commit / attest / health / rescue)
tests/                     Anchor tests
```

## Run

Requirements: Node ≥ 22.5 (uses the built-in `node:sqlite`), pnpm, Rust, Solana CLI, Anchor 0.31, Ollama with `llama3.2:3b` for local LLM decisions.

```bash
pnpm install
# First setup only: cp .env.example .env; never overwrite an existing .env with keys
# Set COINGECKO_API_KEY in .env; keep RUN_MODE=paper and LLM_PROVIDER=ollama
ollama pull llama3.2:3b           # one-time local model download
# Start the Ollama service if it is not already running: brew services start ollama
pnpm day1                         # check CoinGecko + Jupiter endpoints

# dry mode: no network writes, local hashes only
RUN_MODE=dry pnpm agent

# program (localnet tests)
anchor build && anchor test
anchor deploy --provider.cluster devnet

# paper mode: live prices, simulated fills, commits on devnet
RUN_MODE=paper pnpm agent
# or run it in the background (screen) and keep the Mac awake while it runs:
scripts/paper.sh start   # stop | status | log

# export a static snapshot for the dashboard (used when the agent API is offline, e.g. on Vercel)
pnpm --filter @ekaria/agent snapshot

# web
cp apps/web/.env.example apps/web/.env.local
pnpm web
```

Run modes: `dry` (no network writes), `paper` (live prices, simulated fills, commits on devnet), `live` (mainnet, small capital).

## Safety

- Guardrails live in `apps/agent/src/risk/guard.ts` and are checked before every order. The LLM cannot bypass them.
- No trade happens without a successful on-chain commit.
- Keys stay in `.env` on the operator machine and never reach the web app. Run `gitleaks git .` before making the repo public.

## Credits

Data by [CoinGecko API](https://www.coingecko.com/en/api). Swaps via Jupiter.
