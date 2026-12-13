# Ekaria: decisions and changes to the PRD

Original PRD: 6 Dec 2026, written under the project's working name "Tailwind" (not published).
This document records decisions that change or complete the PRD. Where they conflict, this document wins.

## 2026-12-08: name, track and cross-feature rules

### Name
The project is called **Ekaria** (*eka* = one, *aria* = air/wind). "Tailwind" clashed with Tailwind CSS.

### Hackathon rules that answer open PRD questions
| PRD question | Answer (Superteam Earn listing) |
| --- | --- |
| Can we enter more than one track? | One project = one track. A team may enter several tracks with different projects. |
| Projects started before 1 Dec? | Allowed if there is a separate new feature since 1 Dec. Ekaria was built from scratch starting 7 Dec. |
| Starter recipe | A Recipe Builder Kit "with a new skin and little else" is not judged. Ekaria uses no recipe. |
| API key claim | Access form due **12 Dec 23:59 UTC**. Analyst plan is free until 31 Dec. |

Target track: **AI Agents** (framing: an autonomous agent whose decisions can be verified, not just a trading bot).

### Cross-feature rules (conflict resolution)

1. **Emergency exits do not wait for a commit.**
   The rule "no on-chain commit, no trade" applies to normal orders (entry, take-profit, stop-loss, grid).
   Rug Shield and the kill switch sell immediately (slippage ≤ 5%), then **must** record the exit on-chain with
   `record_rescue`, `kind` = 0 (rug shield) or 1 (kill switch). `record_rescue` still works while the agent is halted.

2. **A rescued token is blacklisted permanently.**
   The Health Gate uses 24-hour data, so a token that is being rugged can still score high. The blacklist is
   stored in the database and checked by risk before every buy.

3. **A position is managed by the strategy that opened it.**
   Strategy parameters are stored on the position. When the regime changes, an open position stays with its
   original strategy until it closes. A new mode applies only to new positions. Exception: the Danger regime (Halt) closes positions.

4. **Definition of long-tail.**
   Entry candidates = tokens outside majors/stablecoins/LSTs (the `EXCLUDED_MINTS` list) with liquidity between the
   preset minimum and **$2 million**. Every pool is still scored by the Health Gate for the public Token checker.

5. **Grid is disabled in live mode.**
   With $50–100 of capital, one grid slot is only ~$1 and the fixed cost per swap (priority fee, token account rent)
   eats the profit. Grid still runs in paper/dry. Controlled by `GLOBAL_RULES.gridEnabledLive`.

6. **Commit policy.**
   In the v1 design one `Decision` account cost ≈ 0.0009 SOL of rent; committing every 5 minutes on mainnet ≈ 0.26 SOL/day
   (ledger v2 below removes this cost).
   `COMMIT_POLICY`: `every_cycle` (default for paper/devnet, free) or `trades_only` (default for live/mainnet).
   The full track record is built on devnet; mainnet records the cycles that actually trade.

7. **The decision hash covers inputs and the order.**
   The decision JSON contains the CoinGecko data snapshot (price, liquidity, volume, buys/sells, fetch time),
   the Health Gate factors, the indicator values and the order about to execute. The Verifier shows all of it,
   so every number can be traced to its data (the AI Agents track judging lens).

8. **Score drops below the preset minimum.**
   A position whose score falls below the preset `minHealthScore` (but is still ≥ 40) is closed with normal slippage,
   through a commit like any other order. Below 40, Rug Shield closes it.

9. **The restart cooldown applies to buys only.** Sells (stop-loss, take-profit) keep working after a restart.

10. **Rug Shield: honest claims.**
    Rug Shield reduces losses on gradual rugs and dumps. A liquidity pull inside a single transaction cannot be
    front-run. Rescues from historical data are labelled `replay` and shown as REPLAY in the UI.
    Paper trades are labelled `paper`. (Hackathon rule: fabricated results = disqualification.)

11. **Beat the Agent is in scope (P1, no stake).** A teammate's idea, built 2026-12-13. Every decision now carries `forecast`: the next three 5-minute candles, derived from the same Regime Brain the agent trades with (`ekaria-regime-v2`, `packages/shared/src/forecast.ts`): the regime it acted on plus its EMA/MACD/RSI/Bollinger signals, no LLM. Signals and the deterministic classifier moved to `packages/shared/src/regime.ts` so the web game computes the same numbers. Decisions #66–#69 used the earlier `ekaria-momentum-v1`. From #82 the first predicted candle opens at least 4 minutes after the commit (`MIN_LEAD_SEC`), so players always get 4–9 minutes to draw. The game page shows the call as a sealed receipt (hash and timestamp from the commit event) and opens it at the reveal with the "sealed N minutes before the first candle" check, plus a scored record of the agent's latest calls, so the call is inside the committed hash before the candles form. The same commit transaction carries an SPL Memo (`ekaria:fc:{...}`) with a public copy, so the web game reads it straight from Solana with no backend. The page only trusts memos in transactions paid by the agent authority. Scoring (0–100, 40 for direction + 60 for O/H/L/C closeness scaled by the actual range) runs in the browser; the tally stays in localStorage. Practice rounds replay past candles with the same model. USDC stakes and an on-chain leaderboard stay out (P2).

### On-chain program
- Program ID (devnet/localnet): `7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc`
- `.so` size: ~239 KB → mainnet deploy rent ≈ 0.62 SOL (checked with `solana rent`, 11 Dec 2026; a deploy needs about
  1.25 SOL up front for the temporary buffer account, and about 0.62 SOL comes back).
- Tests: 11/11 pass on localnet (`anchor test`), including attack scenarios.

## 2026-12-11: ledger v2 (security and cost audit)

The audit before the first deploy found:

| # | Finding | Severity | Fix |
| --- | --- | --- | --- |
| 1 | Health score accounts used the global seed `["health", mint]`. Anyone could create their own agent, write a fake score for a mint first, and own that account forever. The Ekaria agent could then no longer write a score for that mint. | High (griefing + fake data) | Seeds became `["health", agent, mint]`; the `updater` field was removed |
| 2 | Every decision created a new account (~0.0009 SOL of rent, not refunded). On mainnet with a 5-minute cycle that is about 0.26 SOL/day. | Cost | Hash chain in `Agent.head` + events. A commit costs only the transaction fee (~0.000005 SOL), about 180× cheaper |
| 3 | Per-account decision proofs could not detect decisions the operator *never* showed | Integrity | Hash chain: deleting, editing or reordering one decision breaks `head` |
| 4 | `recorded_at + 3600` without `checked_add` | Low | `checked_add` |
| 5 | No security contact | Info | `security.txt` in the program (the Solana standard for bug bounty researchers) + `SECURITY.md` |

Behaviour changes:
- Attestations must go in increasing order (`seq ≥ next_attest_seq`); the agent already attests in order.
- The Verifier checks the event in each commit transaction (per row) and matches the full chain against `Agent.head` ("Verify all").
- The agent writes health scores on-chain only when the value changes.
- Because commits are now cheap, `COMMIT_POLICY=every_cycle` is also viable on mainnet (rule #6 stays as an option).

Wallets: every instruction is signed by one wallet (the operator). The program upgrade authority was moved to the separate Dev wallet on 13 Dec 2026.

## 2026-12-12: free local LLM and data-grounded reasons

- AI brain: Ollama `llama3.2:3b`, running locally (free). `apps/agent/src/llm.ts` also supports Gemini, Groq and
  OpenRouter via `LLM_PROVIDER`. The model name is recorded in every decision (`model`).
- The 3B model sometimes nested its answer under a `format` field copied from the input; the nested answer is now unwrapped.
- The 3B model sometimes copied the example sentence from the prompt instead of describing the token. The example was
  removed from the prompt, and an LLM reason that cites no number from the data is rejected (the decision falls back to
  the deterministic classifier).

## 2026-12-13: English-only ledger (reset of the decision history)

The first devnet run (12 Dec, decisions #0–#53 under operator `EoLLnMNUrfMP23qxbC893GC6mzAdhyaLyfvwwrR1ek1Y`, agent PDA
`5tdhKsCULwJUsCz3PJttJ4gnPiSPhs8wt4xbVeXZpH2J`) generated its reasons in Indonesian, and some of them (#2–#5) contained the
copied prompt example described above. Decision text is part of the committed hash, so it cannot be translated afterwards.

We therefore started a new, English-only history under a new operator wallet and agent PDA
`8KxTPM5iSY5L6CfqhsBFQuoVh2CKmCgMWGDEEEN3feV2` (wallets in the table below). The program
itself was only upgraded in place: comments and error messages were translated; the logic is byte-for-byte the same
apart from the message strings (11/11 tests pass, and the deployed bytes match the local build). The old history is not
deleted: it stays on devnet under the old agent PDA and can still be verified there, but the dashboard shows only the
new agent.

### Wallets (2026-12-13)
| Role | Address | Key stored in |
| --- | --- | --- |
| Operator (agent: commit, attest, swap) | `13kigkt3CejKE4v8k3mLafiggMhirbW3WXoPgc12cSsL` | local file `~/.config/solana/ekaria-operator-v2.json` |
| Deployer (upgrade authority until 13 Dec) | `EoLLnMNUrfMP23qxbC893GC6mzAdhyaLyfvwwrR1ek1Y` | local file `~/.config/solana/ekaria-operator.json` |
| Dev (upgrade authority since 13 Dec) | `228bys3eoG4W3FRLsUXjbL2wiWBJTME3xBeP2c4rDwSL` | owner's wallet (never on the project disk) |
| Superteam Earn (prize) | separate owner account | owner's wallet |

Done on 13 Dec 2026 (check with `solana program show 7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc -u devnet`):
`solana program set-upgrade-authority 7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc --new-upgrade-authority 228bys3eoG4W3FRLsUXjbL2wiWBJTME3xBeP2c4rDwSL --skip-new-upgrade-authority-signer-check -k ~/.config/solana/ekaria-operator.json -u devnet`
