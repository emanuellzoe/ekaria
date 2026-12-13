# Ekaria: demo video brief

The story behind the demo video (problem, solution, features, strengths, limits) and the shot-by-shot plan.
**Watch it:** [demo video (2:23)](https://x.com/emanuellzoe/status/2132014330115948789). It is built in [`demo/video`](../demo/video) with Remotion; voice-over and sound come from ElevenLabs.

Numbers below come from the agent's live paper run on 13 Dec 2026 (the video was recorded earlier the same day, so its counters are a little lower) (snapshot behind [ekaria.vercel.app](https://ekaria.vercel.app)).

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
- **It barely trades yet.** In the current run, 2 of 366 decisions placed an order; the rest were Grid, Trend or Halt decisions that only watched. Paper equity is $49.43 from $50 (−1.1% drawdown). The receipts prove *honesty*, not *profitability*.
- **Rug Shield has fired twice** in this run (sell-pressure exits on hyUSD and STONK), so it is lightly tested in live conditions.
- **A receipt proves timing, not truth of the input.** It proves what the agent saw and decided, and when. If CoinGecko data were wrong, the receipt would faithfully record the wrong data.
- **One operator key, one machine.** The agent runs on a single Mac; the operator could stop committing (which would show as a gap in time, not a hidden edit).
- **Small LLM.** llama3.2 3B keeps costs at zero but writes plain reasoning; the strategy itself is rule-based indicators.
- **The website is a snapshot.** For the hackathon it is served statically from an exported snapshot, so it refreshes when a new snapshot is deployed, not live.
- **Ledger fields are still trading-shaped** (`mode`, `mint`), even though the hash itself can cover any JSON.

## 6. The video (~2:23)

Format: 1920×1080, 30 fps. A cinematic kinetic-type launch film: slow-drifting blurred lime orbs, words that resolve out of blur, cuts between dark and pale scenes, a slot-machine word, stacked type, a grid layout and floating 3D product cards. Black + lime (#c8ff3d), Geist. Every on-screen number is real, except the candle-game round, which is a re-enactment. Voice: ElevenLabs `eleven_v3`, voice "Chris" (casual, conversational); the script is written the way a person talks. Captions appear only where they help: the opening skit and the "try it" walkthrough. In the kinetic-type scenes the type already carries the words. Animations and sound cues are locked to the narrator's word timings from ElevenLabs.

| # | Scene | Voice-over | On screen | Sound |
| --- | --- | --- | --- | --- |
| 1 | **Hook: character skit** | "Every trading bot says the same thing. Trust me." | Pixel-art **TrustMeBot** with "+1,284%" and "trust me bro."; **Eki** pops up, squints: "receipts?". The bot's bubble is struck through, it sweats and is swiped off. | boing, 8-bit blips, pop, glitch, swipe |
| 2 | Evolved | "Trading moved on-chain. Trust never did." | Small centered type blurs in, then "Trust never did." | whoosh, tick, swell |
| 3 | Rebuilt | "So we rebuilt it. Meet Ekaria." | Pale scene, scattered "So we rebuilt it." → dark cut, logo spins in, wordmark letter by letter | impact, shimmer |
| 4 | Roller | "An AI agent for small Solana tokens. It scores them, seals every decision…" | "Ekaria" + a rolling lime word (scores tokens / seals decisions / trades on Solana / keeps receipts), cursor | slot-machine rolls |
| 5 | Health | "Every five minutes, thousands of pools get a health score… Under seventy-five? Skipped." | Stacked outline "HEALTH", real tokens with logos and scores orbiting, counter to 7,954 | pops, stamp |
| 6 | Grid | "Scan. Seal. Trade. Every receipt goes on-chain before the move." | Grid lines draw in; words, token logos, receipt #, hash, health 98/100, Solana logo fill the cells | ticks, stamp |
| 7 | Chain | "Each one is chained to the last. Edit a single receipt, and the whole chain breaks…" | Tilted app screenshots; real receipts #268–#271 linked, then the links turn red | ticks, glitch |
| 8 | Tamper Lab | "Try it. Fake a win in the Tamper Lab. Solana won't match." | Tamper Lab card, "fake a win?" → glitch "✗ hash doesn't match" | type, glitch, alarm |
| 9 | Rug Shield | "When a pool starts draining, Rug Shield sells to USDC. On the record." | Red orbs, "smells a rug?", real hyUSD → USDC, tx signature | alarm, swipe, chime |
| 10 | **The candle game** | "Now, the fun part. The AI seals its guess for the next three candles. You draw yours, and lock it in… Then the real candles close, and both get scored. So… can you beat the AI?" | Motion version of `/verifier#play`: PSOL/SOL chart with the guess zone, the agent's receipt slammed with a SEALED stamp, a cursor drags three guess candles (bars and dots), "lock my guess", lock timer flips to "locked ✓", real candles grow in, the receipt opens, scores count up (you 74 · agent 81), then "can you beat the AI?". The round is a re-enactment with illustrative candles. | stamp, ticks, riser, chime, roll, impact |
| 11 | **Try it: Token Scanner** | "Okay, let's actually try it. Not sure about a token? Just search it…" | Real recording of the live site: types "ponke", opens the row, every health factor shows | whoosh |
| 12 | Try it: Agent | "The agent page shows what it's doing…" | `/dashboard`, scrolling through recent decisions and the pipeline | whoosh |
| 13 | Try it: Verify | "On Verify, hit verify all…" | Clicks "Verify all", every row turns "✓ in chain", "Chain intact" | whoosh |
| 14 | Try it: Tamper Lab | "Now try to cheat…" | Picks a fake edit, runs it, "TAMPERING DETECTED" | whoosh |
| 15 | Try it: Candle game | "And the candle game…" | Practice round: drags three candles, locks, reveal; the agent wins this one (real result of that round) | whoosh |
| 16 | Outro | "Stop trusting. Start checking. Ekaria." | Type → logo, ekaria.vercel.app, Solana + CoinGecko API | swell, impact, shimmer |

Music: a short loop made with ElevenLabs sound generation (the Music API needs a paid plan), ducked under the voice. Loudness is normalised (voice −16, effects −20, music −18 LUFS).

**Characters.** Eki and TrustMeBot are original pixel-art characters drawn for this video (`demo/video/src/mascots.tsx`). They are not based on any existing brand mascot.

## 7. Making it

```bash
cd demo/video
pnpm install --ignore-workspace
pnpm data     # real numbers + token logos from the snapshot
node scripts/record-try.mjs <port>   # "try it" clips from the live site (needs a browser started with --remote-debugging-port)
pnpm audio    # ElevenLabs: voice-over (with word timings), 16 sound effects, music loop
pnpm studio   # preview and adjust
pnpm render   # → out/ekaria-demo.mp4
```

`ELEVENLABS_API_KEY` goes in the repo's `.env` (gitignored). Voice lines, sound prompts and the music prompt live in [`demo/video/src/script.ts`](../demo/video/src/script.ts).
