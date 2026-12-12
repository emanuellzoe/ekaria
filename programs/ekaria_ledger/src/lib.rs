//! ekaria_ledger v2: a cheap, tamper-evident ledger of agent decisions.
//!
//! Cost design: decisions are NOT stored as one account each (that would cost ~0.0009 SOL rent per decision).
//! Each commit folds the decision hash into a single hash chain (`Agent.head`) and emits an event.
//! A commit costs only the transaction fee (~0.000005 SOL) and on-chain state stays O(1).
//!
//!   new_head = sha256(old_head || seq (u64 LE) || decision_hash)
//!
//! Anyone can recompute the chain from the published decision JSON and compare it with `Agent.head`:
//! a deleted, edited or reordered decision is detected immediately.
//!
//! Trust model:
//! - The program holds no funds (no token transfers, no CPI), so there is nothing to steal.
//! - Every write instruction can only be called by the agent's `authority` (operator wallet) on its own PDA.
//! - Outcome numbers (prices, PnL) are reported by the operator; the swap signature in `swap_sig`
//!   lets anyone check the fill on an explorer.
//!
//! Units: prices in pico-USD (1e-12) u64, sizes/liquidity in micro-USD (1e-6) u64, PnL in basis points i32.
use anchor_lang::prelude::*;
use anchor_lang::solana_program::hash::hashv;

#[cfg(not(feature = "no-entrypoint"))]
use solana_security_txt::security_txt;

declare_id!("7ev31yaPxTb11HqB574qu9H4HuwNuFUviF81C6siTDsc");

#[cfg(not(feature = "no-entrypoint"))]
security_txt! {
    name: "Ekaria Ledger",
    project_url: "https://github.com/emanuellzoe/ekaria",
    contacts: "link:https://github.com/emanuellzoe/ekaria/security/advisories/new",
    policy: "https://github.com/emanuellzoe/ekaria/blob/main/SECURITY.md",
    source_code: "https://github.com/emanuellzoe/ekaria"
}

pub const STATUS_ACTIVE: u8 = 0;
pub const STATUS_HALTED: u8 = 1;

pub const MODE_HALT: u8 = 2; // 0 = trend, 1 = grid, 2 = halt
pub const MAX_PRESET: u8 = 2; // 0 = safe, 1 = balanced, 2 = aggressive

/// Emergency exits may sell WITHOUT a prior commit, but must be recorded with record_rescue.
pub const EXIT_KILL_SWITCH: u8 = 1; // 0 = rug shield, 1 = kill switch

pub const RESCUE_FINALIZE_DELAY_SECS: i64 = 3600;

#[program]
pub mod ekaria_ledger {
    use super::*;

    pub fn init_agent(ctx: Context<InitAgent>, preset: u8) -> Result<()> {
        require!(preset <= MAX_PRESET, LedgerError::InvalidPreset);
        let agent = &mut ctx.accounts.agent;
        agent.authority = ctx.accounts.authority.key();
        agent.preset = preset;
        agent.status = STATUS_ACTIVE;
        agent.commit_count = 0;
        agent.attest_count = 0;
        agent.next_attest_seq = 0;
        agent.rescue_count = 0;
        agent.head = [0u8; 32];
        agent.bump = ctx.bumps.agent;
        emit!(AgentInitialized { agent: agent.key(), authority: agent.authority, preset });
        Ok(())
    }

    pub fn set_status(ctx: Context<AgentOnly>, status: u8) -> Result<()> {
        require!(status <= STATUS_HALTED, LedgerError::InvalidStatus);
        let agent = &mut ctx.accounts.agent;
        agent.status = status;
        emit!(StatusChanged { agent: agent.key(), status });
        Ok(())
    }

    /// Record a decision BEFORE it is executed. Only while the agent is active; seq must be sequential.
    pub fn commit_decision(ctx: Context<AgentOnly>, seq: u64, hash: [u8; 32], mode: u8, mint: Pubkey) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        require!(agent.status == STATUS_ACTIVE, LedgerError::AgentHalted);
        require!(seq == agent.commit_count, LedgerError::SeqOutOfOrder);
        require!(mode <= MODE_HALT, LedgerError::InvalidMode);

        let head = hashv(&[&agent.head, &seq.to_le_bytes(), &hash]).to_bytes();
        agent.head = head;
        agent.commit_count = seq.checked_add(1).ok_or(LedgerError::Overflow)?;

        let committed_at = Clock::get()?.unix_timestamp;
        emit!(DecisionCommitted { agent: agent.key(), seq, hash, mode, mint, head, committed_at });
        Ok(())
    }

    /// Record the execution result. Only for committed decisions, once per decision, with seq increasing
    /// (no per-decision storage: O(1)).
    pub fn attest_outcome(
        ctx: Context<AgentOnly>,
        seq: u64,
        swap_sig: [u8; 64],
        price_in: u64,
        price_out: u64,
        size: u64,
        pnl_bps: i32,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        require!(seq < agent.commit_count, LedgerError::NotCommitted);
        require!(seq >= agent.next_attest_seq, LedgerError::AlreadyAttested);

        agent.next_attest_seq = seq.checked_add(1).ok_or(LedgerError::Overflow)?;
        agent.attest_count = agent.attest_count.checked_add(1).ok_or(LedgerError::Overflow)?;

        let attested_at = Clock::get()?.unix_timestamp;
        emit!(OutcomeAttested { agent: agent.key(), seq, swap_sig, price_in, price_out, size, pnl_bps, attested_at });
        Ok(())
    }

    /// Token health score, one account per (agent, mint). The account is created once; later updates
    /// cost only the transaction fee. Other agents cannot touch it (the seeds include the agent).
    pub fn update_health(ctx: Context<UpdateHealth>, mint: Pubkey, score: u8, reason_hash: [u8; 32]) -> Result<()> {
        require!(score <= 100, LedgerError::InvalidScore);
        let updated_at = Clock::get()?.unix_timestamp;
        let hs = &mut ctx.accounts.health;
        hs.agent = ctx.accounts.agent.key();
        hs.mint = mint;
        hs.score = score;
        hs.reason_hash = reason_hash;
        hs.updated_at = updated_at;
        hs.bump = ctx.bumps.health;
        emit!(HealthUpdated { agent: hs.agent, mint, score, reason_hash, updated_at });
        Ok(())
    }

    /// Record an emergency exit (rug shield / kill switch). Deliberately allowed while halted.
    pub fn record_rescue(
        ctx: Context<RecordRescue>,
        seq: u64,
        mint: Pubkey,
        liq_before: u64,
        liq_after: u64,
        exit_price: u64,
        kind: u8,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        require!(seq == agent.rescue_count, LedgerError::SeqOutOfOrder);
        require!(kind <= EXIT_KILL_SWITCH, LedgerError::InvalidExitKind);
        agent.rescue_count = seq.checked_add(1).ok_or(LedgerError::Overflow)?;

        let recorded_at = Clock::get()?.unix_timestamp;
        let r = &mut ctx.accounts.rescue;
        r.agent = agent.key();
        r.seq = seq;
        r.mint = mint;
        r.liq_before = liq_before;
        r.liq_after = liq_after;
        r.exit_price = exit_price;
        r.price_after_1h = 0;
        r.recorded_at = recorded_at;
        r.kind = kind;
        r.finalized = false;
        r.bump = ctx.bumps.rescue;
        emit!(RescueRecorded { agent: r.agent, seq, mint, liq_before, liq_after, exit_price, kind, recorded_at });
        Ok(())
    }

    /// Price one hour after the exit, showing whether the exit saved funds. Once only.
    pub fn finalize_rescue(ctx: Context<FinalizeRescue>, seq: u64, price_after_1h: u64) -> Result<()> {
        let r = &mut ctx.accounts.rescue;
        require!(!r.finalized, LedgerError::AlreadyFinalized);
        let ready_at = r.recorded_at.checked_add(RESCUE_FINALIZE_DELAY_SECS).ok_or(LedgerError::Overflow)?;
        require!(Clock::get()?.unix_timestamp >= ready_at, LedgerError::TooEarly);
        r.price_after_1h = price_after_1h;
        r.finalized = true;
        emit!(RescueFinalized { agent: r.agent, seq, price_after_1h });
        Ok(())
    }
}

// ---------------- accounts ----------------

#[account]
#[derive(InitSpace)]
pub struct Agent {
    pub authority: Pubkey,
    pub preset: u8,
    pub status: u8,
    pub commit_count: u64,
    pub attest_count: u64,
    /// Smallest seq that may still be attested (guarantees one attestation per decision).
    pub next_attest_seq: u64,
    pub rescue_count: u64,
    /// Tip of the hash chain over all decisions.
    pub head: [u8; 32],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct HealthScore {
    pub agent: Pubkey,
    pub mint: Pubkey,
    pub score: u8,
    pub updated_at: i64,
    pub reason_hash: [u8; 32],
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Rescue {
    pub agent: Pubkey,
    pub seq: u64,
    pub mint: Pubkey,
    pub liq_before: u64,
    pub liq_after: u64,
    pub exit_price: u64,
    pub price_after_1h: u64,
    pub recorded_at: i64,
    pub kind: u8,
    pub finalized: bool,
    pub bump: u8,
}

// ---------------- contexts ----------------
// Every Agent account is derived from its own authority and checked with has_one, so no other
// wallet can write to this agent's ledger.

#[derive(Accounts)]
pub struct InitAgent<'info> {
    #[account(init, payer = authority, space = 8 + Agent::INIT_SPACE, seeds = [b"agent", authority.key().as_ref()], bump)]
    pub agent: Account<'info, Agent>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AgentOnly<'info> {
    #[account(mut, seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(mint: Pubkey)]
pub struct UpdateHealth<'info> {
    #[account(seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + HealthScore::INIT_SPACE,
        seeds = [b"health", agent.key().as_ref(), mint.as_ref()],
        bump
    )]
    pub health: Account<'info, HealthScore>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(seq: u64)]
pub struct RecordRescue<'info> {
    #[account(mut, seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    #[account(
        init,
        payer = authority,
        space = 8 + Rescue::INIT_SPACE,
        seeds = [b"rescue", agent.key().as_ref(), &seq.to_le_bytes()],
        bump
    )]
    pub rescue: Account<'info, Rescue>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(seq: u64)]
pub struct FinalizeRescue<'info> {
    #[account(seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    #[account(mut, seeds = [b"rescue", agent.key().as_ref(), &seq.to_le_bytes()], bump = rescue.bump, has_one = agent)]
    pub rescue: Account<'info, Rescue>,
    pub authority: Signer<'info>,
}

// ---------------- events ----------------

#[event]
pub struct AgentInitialized { pub agent: Pubkey, pub authority: Pubkey, pub preset: u8 }
#[event]
pub struct StatusChanged { pub agent: Pubkey, pub status: u8 }
#[event]
pub struct DecisionCommitted { pub agent: Pubkey, pub seq: u64, pub hash: [u8; 32], pub mode: u8, pub mint: Pubkey, pub head: [u8; 32], pub committed_at: i64 }
#[event]
pub struct OutcomeAttested { pub agent: Pubkey, pub seq: u64, pub swap_sig: [u8; 64], pub price_in: u64, pub price_out: u64, pub size: u64, pub pnl_bps: i32, pub attested_at: i64 }
#[event]
pub struct HealthUpdated { pub agent: Pubkey, pub mint: Pubkey, pub score: u8, pub reason_hash: [u8; 32], pub updated_at: i64 }
#[event]
pub struct RescueRecorded { pub agent: Pubkey, pub seq: u64, pub mint: Pubkey, pub liq_before: u64, pub liq_after: u64, pub exit_price: u64, pub kind: u8, pub recorded_at: i64 }
#[event]
pub struct RescueFinalized { pub agent: Pubkey, pub seq: u64, pub price_after_1h: u64 }

// ---------------- errors ----------------

#[error_code]
pub enum LedgerError {
    #[msg("Invalid preset (0=safe, 1=balanced, 2=aggressive)")]
    InvalidPreset,
    #[msg("Invalid status")]
    InvalidStatus,
    #[msg("Invalid mode")]
    InvalidMode,
    #[msg("Score must be 0-100")]
    InvalidScore,
    #[msg("Agent is halted")]
    AgentHalted,
    #[msg("seq must be sequential with no gaps")]
    SeqOutOfOrder,
    #[msg("Decision has not been committed")]
    NotCommitted,
    #[msg("Decision already attested, or attestation order went backwards")]
    AlreadyAttested,
    #[msg("Rescue already finalized")]
    AlreadyFinalized,
    #[msg("A rescue can be finalized at least 1 hour after it was recorded")]
    TooEarly,
    #[msg("Invalid exit kind (0=rug shield, 1=kill switch)")]
    InvalidExitKind,
    #[msg("Overflow")]
    Overflow,
}
