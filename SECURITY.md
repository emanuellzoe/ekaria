# Security policy

## Scope

- On-chain program `ekaria_ledger` (`programs/ekaria_ledger`), program ID `7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc`.
- The Ekaria agent (`apps/agent`) and dashboard (`apps/web`).

## Reporting a vulnerability

Please report privately through [GitHub security advisories](https://github.com/emanuellzoe/ekaria/security/advisories/new).
Do not open a public issue for a vulnerability. We aim to reply within 72 hours.

## Threat model

`ekaria_ledger` holds **no funds**: it makes no token transfers and no cross-program calls. It is an append-only record of
an agent's decisions, outcomes, token health scores and emergency exits.

| Property | How it is enforced |
| --- | --- |
| Only the agent's own wallet can write to its ledger | Every write checks `seeds = ["agent", authority]` and `has_one = authority`, with `authority` as a required signer |
| Decisions cannot be deleted, edited or reordered after the fact | Each commit folds `sha256(head ‖ seq ‖ decision_hash)` into `Agent.head`; anyone can recompute the chain from the published decisions |
| Commit happens before execution | `seq` must equal `commit_count`; an outcome can only be attested for `seq < commit_count` |
| Each outcome is attested once | `attest_outcome` requires `seq ≥ next_attest_seq` and then advances it |
| One agent cannot overwrite another agent's health scores | Health accounts are seeded by `["health", agent, mint]` |
| Arithmetic cannot wrap | `checked_add` everywhere and `overflow-checks = true` in the release profile |

### Known trust assumptions

- Prices, sizes and PnL in `attest_outcome` and `finalize_rescue` are reported by the operator. The swap transaction
  signature is recorded so anyone can check the fill on an explorer.
- If the operator keypair leaks, an attacker can append decisions to this agent's ledger (but cannot rewrite earlier
  ones). Recovery is a new operator wallet and a new agent account.
- The program is upgradeable. The upgrade authority is the project's dev wallet
  `228bys3eoG4W3FRLsUXjbL2wiWBJTME3xBeP2c4rDwSL`, separate from the operator wallet that runs the agent.
