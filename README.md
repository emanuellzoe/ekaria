# Ekaria

An AI agent that trades long-tail Solana tokens. It trades only healthy tokens, switches strategy with market conditions, locks every decision on-chain before it trades, and exits a position as soon as pool liquidity is pulled.

Built for **Long Tail (CoinGecko API × Superteam)**, AI agents track.

| Layer | What it does |
| --- | --- |
| **Health Gate** | Scores Solana pools 0–100 from CoinGecko on-chain data (liquidity, volume/liquidity, pool age, volatility, buy/sell flow). Tokens below 60 are rejected. The configured LLM writes the reason. |
| **Regime Brain** | Every 5 minutes: EMA 9/21, MACD, RSI, Bollinger and global sentiment → Trend / Grid / Halt. The configured LLM routes; a deterministic classifier takes over on timeout. 30-minute hysteresis. |
| **Proof Layer** | `hash(decision)` is committed to the `ekaria_ledger` program before any trade, then the outcome is attested. The public Verifier recomputes the hash in the browser. |
| **Rug Shield** | Watches held pools. Liquidity −30% in 5 min, health < 40, or > 80% sells → sell to USDC (≤ 5% slippage) and record a rescue on-chain. Rescued tokens are blacklisted. |

Decisions that resolve conflicts between these layers (emergency exits, mode switches, long-tail definition, commit policy) are in [`docs/DECISIONS.md`](docs/DECISIONS.md).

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

# web
cp apps/web/.env.example apps/web/.env.local
pnpm web
```

Run modes: `dry` (no network writes), `paper` (live prices, simulated fills, commits on devnet), `live` (mainnet, small capital).

## Safety

- Guardrails live in `apps/agent/src/risk/guard.ts` and are checked before every order. The LLM cannot bypass them.
- No trade happens without a successful on-chain commit.
- Keys stay in `.env` on the operator machine and never reach the web app. Run `gitleaks detect` before making the repo public.

## Credits

Data by [CoinGecko API](https://www.coingecko.com/en/api). Swaps via Jupiter. Concepts inspired by Gridora and Neural Alpha (BNB Hack: AI Trading Agent Edition); no code was copied.
