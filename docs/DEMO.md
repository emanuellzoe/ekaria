# Ekaria: demo video brief

The story behind the demo video (problem, solution, features, strengths, limits) and the shot-by-shot plan.
The video itself is built in [`demo/video`](../demo/video) with Remotion; voice-over and sound come from ElevenLabs.

Numbers below come from the agent's live paper run on 13 Dec 2026 (snapshot behind [ekaria.vercel.app](https://ekaria.vercel.app)).

---

## 1. The problem

**Every AI trading bot says "trust me", and nobody can check.**

- A track record is a screenshot or a dashboard the bot's owner controls. Both can be edited after the fact: losing trades deleted, winners invented, the "AI reasoning" rewritten once the price has moved.
- "AI agent" claims are the least checkable of all. You can't see what data the model saw, what it decided, or whether it decided *before* or *after* the market moved.
- Long-tail Solana tokens make it worse. They are fast, thin and rug-prone: a bot that claims it "avoided the rug" or "called the pump" is exactly the bot you can least verify.

So the real question isn't "is this bot profitable?" It is **"can I prove what this bot did, and when?"**

## 2. The solution: Ekaria

**Ekaria is an AI agent that trades long-tail Solana tokens and writes a receipt to Solana *before* every move.**

1. Every 5 minutes it pulls CoinGecko on-chain data for ~170 Solana pools.
2. It scores each pool, picks a strategy, and forecasts the next three candles.
3. It hashes everything (the exact CoinGecko numbers it saw, its reasoning, its forecast, the order it is about to place) and commits that hash to its own `ekaria_ledger` account on Solana.
4. **Only then** does it trade. No commit, no trade.
5. Each receipt is chained to the previous one (`head = sha256(head ‖ seq ‖ decision_hash)`), so no receipt can later be deleted, edited or reordered without breaking the chain.
6. Anyone can re-check the whole history in a browser, with no login and no trust in Ekaria's server.

## 3. Features

| Feature | What it does | Where |
| --- | --- | --- |
| **Health Gate** | Scores Solana pools 0–100 from CoinGecko on-chain data: liquidity, volume/liquidity, pool age, volatility, buy/sell flow. The default `safe` preset only trades 75+; below 60 is rejected outright. | `/tokens` (table of the 500 best-scored pools, with logos, filters, search) |
| **Regime Brain** | EMA 9/21, MACD, RSI, Bollinger and global sentiment pick **Trend / Grid / Halt**. A local LLM (llama3.2 3B via Ollama) routes and writes the reason; a deterministic classifier takes over on timeout. | `/dashboard` |
| **Proof Layer** | Commit-before-act hash chain on Solana (devnet), then `attest_outcome` records the result. ~0.000005 SOL per commit, constant-size on-chain state. | every receipt, `/verifier` |
| **Rug Shield** | Watches held pools. Liquidity −30% in 5 min, health < 40 or sells > 80% → sell to USDC and record the rescue on-chain; the token is blacklisted. | `/feed` |
| **Verifier** | Re-hashes every decision in the browser and folds the full chain against the on-chain `head`. | `/verifier` |
| **Tamper Lab** | Edit a real receipt (fake a win, pump a score, rewrite the reasoning) and watch the hash and every later link break. Edits never leave the browser. | `/verifier#tamper` |
| **Beat the AI** | The agent's 3-candle forecast is sealed on Solana. Players draw theirs before the candles form; both are scored 0–100 against real CoinGecko OHLC. | `/verifier#play` |
| **Receipts for any agent** | The ledger program is permissionless: any wallet can open its own ledger and use the same receipts for a different AI agent. | `programs/ekaria_ledger` |

## 4. Strengths

- **Commit-before-act, enforced in code.** The trade path refuses to run without a successful on-chain commit, so the receipt always predates the action.
- **Verification needs no trust in us.** The browser recomputes hashes and reads Solana directly; the static website could be a stranger's mirror and the check would still hold.
- **Tamper-evident history, not just a log.** The hash chain catches deletions, edits *and* reordering, which a plain list of signed messages would not.
- **CoinGecko data is the core, and it's auditable.** The exact numbers behind each decision are inside the hashed JSON, so every claim traces back to CoinGecko on-chain data.
- **Cheap and scalable.** Only a 32-byte hash per decision goes on-chain; no per-decision rent.
- **People can feel the proof.** Tamper Lab and Beat the AI turn "cryptographic verification" into something you try in ten seconds.
- **Reusable.** Any agent, not just a trading one, can use the same ledger.
- **Free to run.** Local LLM, devnet, paper money: no paid AI API, no real funds at risk.

## 5. Limits (honest)

- **Paper trading on devnet.** Prices and data are real; fills are simulated at live quotes and labelled. Mainnet live mode exists in the code but was never run.
- **It barely trades yet.** In the current run, 1 of 272 decisions placed an order; the rest were Grid decisions that only watched. Paper equity is $49.58 from $50 (−0.8% drawdown). The receipts prove *honesty*, not *profitability*.
- **Rug Shield has fired once** in this run (a sell-pressure exit on hyUSD), so it is lightly tested in live conditions.
- **A receipt proves timing, not truth of the input.** It proves what the agent saw and decided, and when. If CoinGecko data were wrong, the receipt would faithfully record the wrong data.
- **One operator key, one machine.** The agent runs on a single Mac; the operator could stop committing (which would show as a gap in time, not a hidden edit).
- **Small LLM.** llama3.2 3B keeps costs at zero but writes plain reasoning; the strategy itself is rule-based indicators.
- **The website is a snapshot.** For the hackathon it is served statically from an exported snapshot, so it refreshes when a new snapshot is deployed, not live.
- **Ledger fields are still trading-shaped** (`mode`, `mint`), even though the hash itself can cover any JSON.

## 6. The video (~90 s)

Format: 1920×1080, 30 fps. Black + lime (#c8ff3d), Geist. Reels-style burned-in captions with the spoken word in lime. Every on-screen number is real.

| # | Scene | Voice-over | On screen | Sound |
| --- | --- | --- | --- | --- |
| 1 | **Hook: character skit** | "Every trading bot says the same thing. Trust me." | Pixel-art **TrustMeBot** (sunglasses, gold chain) slides in, "+1,284%" bouncing over its head, bubble types "trust me bro.". **Eki**, Ekaria's lime mascot, pops up, squints, bubble: "receipts?". The bot's bubble gets struck through in lime, it sweats and is swiped off. | boing, 8-bit blips, pop, glitch, swipe |
| 2 | Problem | "But screenshots can be faked, and track records can be edited after the fact…" | A PnL screenshot whose number is being retyped to +1,284% | typing, glitch |
| 3 | Intro | "Meet Ekaria. An AI agent that trades small Solana tokens, and keeps its receipts." | Logo spins in, seam draws, wordmark slides | riser, impact, chime |
| 4 | Health Gate | "Every five minutes, it scores Solana pools… Under seventy-five? It won't touch it." | Counter rolls up; real tokens with logos slide in (WBTC, SPCX, ZEC…), rejected ones struck through | ticks, stamp |
| 5 | Proof Layer | "Then it reads the chart, picks a plan, and guesses the next three candles… Receipt first. Trade second." | Candles draw, dashed "ai guess" zone, lime scan seals, the real latest receipt prints | riser, stamp, printer |
| 6 | Hash chain | "Every receipt is chained to the one before it…" | Real receipts linked; one is edited, every later link breaks | ticks, glitch |
| 7 | Tamper Lab | "Don't believe us? Open the Tamper Lab…" | health 42 → 95, loss → win; browser hash ≠ Solana hash | typing, glitch, alarm |
| 8 | Rug Shield | "And when a pool starts draining, Rug Shield sells to USDC…" | Real rescue: hyUSD sell pressure crosses 80%, SOLD stamp, tx signature | alarm, stamp, chime |
| 9 | Beat the AI | "You can even play against it…" | Sealed call (blurred), player's candles, real candles, scores 56 vs 95 | typing, chime |
| 10 | Outro | "Ekaria. Stop trusting. Start checking." | Big type → logo, ekaria.vercel.app, Solana + CoinGecko API | impact |

**Characters.** Eki and TrustMeBot are original pixel-art characters drawn for this video (`demo/video/src/mascots.tsx`), in the style of Instagram character-skit reels. They are not based on any existing brand mascot.

## 7. Making it

```bash
cd demo/video
pnpm install --ignore-workspace
pnpm data     # real numbers + token logos from the snapshot
pnpm audio    # ElevenLabs: voice-over (with word timings for captions), 14 sound effects, music bed
pnpm studio   # preview and adjust
pnpm render   # → out/ekaria-demo.mp4
```

`ELEVENLABS_API_KEY` goes in the repo's `.env` (gitignored). Voice lines, sound prompts and the music prompt live in [`demo/video/src/script.ts`](../demo/video/src/script.ts).
