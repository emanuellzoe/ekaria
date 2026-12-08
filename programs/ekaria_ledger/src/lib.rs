//! ekaria_ledger: hanya hash dan angka ringkas. Data lengkap ada off-chain
//! dan dicocokkan lewat hash di halaman Verifier.
//!
//! Satuan:
//! - harga: pico-USD (1e-12 USD) dalam u64 → cukup untuk token long-tail yang sangat murah
//! - ukuran / likuiditas: micro-USD (1e-6 USD) dalam u64
//! - pnl: basis poin (i32)
use anchor_lang::prelude::*;

declare_id!("11111111111111111111111111111111");

pub const STATUS_ACTIVE: u8 = 0;
pub const STATUS_HALTED: u8 = 1;

pub const DECISION_COMMITTED: u8 = 0;
pub const DECISION_ATTESTED: u8 = 1;

pub const MODE_TREND: u8 = 0;
pub const MODE_GRID: u8 = 1;
pub const MODE_HALT: u8 = 2;

#[program]
pub mod ekaria_ledger {
    use super::*;

    pub fn init_agent(ctx: Context<InitAgent>, preset: u8) -> Result<()> {
        require!(preset <= 2, LedgerError::InvalidPreset);
        let agent = &mut ctx.accounts.agent;
        agent.authority = ctx.accounts.authority.key();
        agent.preset = preset;
        agent.status = STATUS_ACTIVE;
        agent.commit_count = 0;
        agent.attest_count = 0;
        agent.rescue_count = 0;
        agent.bump = ctx.bumps.agent;
        emit!(AgentInitialized { agent: agent.key(), authority: agent.authority, preset });
        Ok(())
    }

    pub fn set_status(ctx: Context<AgentAuthority>, status: u8) -> Result<()> {
        require!(status <= STATUS_HALTED, LedgerError::InvalidStatus);
        ctx.accounts.agent.status = status;
        emit!(StatusChanged { agent: ctx.accounts.agent.key(), status });
        Ok(())
    }

    pub fn commit_decision(
        ctx: Context<CommitDecision>,
        seq: u64,
        hash: [u8; 32],
        mode: u8,
        mint: Pubkey,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        require!(agent.status == STATUS_ACTIVE, LedgerError::AgentHalted);
        require!(seq == agent.commit_count, LedgerError::SeqOutOfOrder);
        require!(mode <= MODE_HALT, LedgerError::InvalidMode);

        let now = Clock::get()?.unix_timestamp;
        let d = &mut ctx.accounts.decision;
        d.agent = agent.key();
        d.seq = seq;
        d.hash = hash;
        d.mode = mode;
        d.mint = mint;
        d.committed_at = now;
        d.status = DECISION_COMMITTED;
        d.bump = ctx.bumps.decision;

        agent.commit_count = agent.commit_count.checked_add(1).ok_or(LedgerError::Overflow)?;
        emit!(DecisionCommitted { agent: agent.key(), seq, hash, mode, mint, committed_at: now });
        Ok(())
    }

    pub fn attest_outcome(
        ctx: Context<AttestOutcome>,
        seq: u64,
        swap_sig: [u8; 64],
        price_in: u64,
        price_out: u64,
        size: u64,
        pnl_bps: i32,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let d = &mut ctx.accounts.decision;
        require!(d.status == DECISION_COMMITTED, LedgerError::AlreadyAttested);
        require!(now >= d.committed_at, LedgerError::AttestBeforeCommit);

        d.status = DECISION_ATTESTED;
        d.outcome = Outcome { swap_sig, price_in, price_out, size, pnl_bps, attested_at: now };

        let agent = &mut ctx.accounts.agent;
        agent.attest_count = agent.attest_count.checked_add(1).ok_or(LedgerError::Overflow)?;
        emit!(OutcomeAttested { agent: agent.key(), seq, swap_sig, price_in, price_out, size, pnl_bps, attested_at: now });
        Ok(())
    }

    pub fn update_health(ctx: Context<UpdateHealth>, mint: Pubkey, score: u8, reason_hash: [u8; 32]) -> Result<()> {
        require!(score <= 100, LedgerError::InvalidScore);
        let hs = &mut ctx.accounts.health;
        let signer = ctx.accounts.authority.key();
        // Akun baru: updater masih default. Akun lama: hanya updater asli boleh menulis.
        require!(hs.updater == Pubkey::default() || hs.updater == signer, LedgerError::Unauthorized);

        let now = Clock::get()?.unix_timestamp;
        hs.mint = mint;
        hs.score = score;
        hs.reason_hash = reason_hash;
        hs.updated_at = now;
        hs.updater = signer;
        hs.bump = ctx.bumps.health;
        emit!(HealthUpdated { mint, score, reason_hash, updated_at: now });
        Ok(())
    }

    pub fn record_rescue(
        ctx: Context<RecordRescue>,
        seq: u64,
        mint: Pubkey,
        liq_before: u64,
        liq_after: u64,
        exit_price: u64,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        require!(seq == agent.rescue_count, LedgerError::SeqOutOfOrder);

        let now = Clock::get()?.unix_timestamp;
        let r = &mut ctx.accounts.rescue;
        r.agent = agent.key();
        r.seq = seq;
        r.mint = mint;
        r.liq_before = liq_before;
        r.liq_after = liq_after;
        r.exit_price = exit_price;
        r.price_after_1h = 0;
        r.recorded_at = now;
        r.finalized = false;
        r.bump = ctx.bumps.rescue;

        agent.rescue_count = agent.rescue_count.checked_add(1).ok_or(LedgerError::Overflow)?;
        emit!(RescueRecorded { agent: agent.key(), seq, mint, liq_before, liq_after, exit_price, recorded_at: now });
        Ok(())
    }

    pub fn finalize_rescue(ctx: Context<FinalizeRescue>, seq: u64, price_after_1h: u64) -> Result<()> {
        let r = &mut ctx.accounts.rescue;
        require!(!r.finalized, LedgerError::AlreadyFinalized);
        let now = Clock::get()?.unix_timestamp;
        require!(now >= r.recorded_at + 3600, LedgerError::TooEarly);
        r.price_after_1h = price_after_1h;
        r.finalized = true;
        emit!(RescueFinalized { agent: r.agent, seq, price_after_1h });
        Ok(())
    }
}

// ---------------- akun ----------------

#[account]
#[derive(InitSpace)]
pub struct Agent {
    pub authority: Pubkey,
    pub preset: u8,
    pub status: u8,
    pub commit_count: u64,
    pub attest_count: u64,
    pub rescue_count: u64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Outcome {
    pub swap_sig: [u8; 64],
    pub price_in: u64,
    pub price_out: u64,
    pub size: u64,
    pub pnl_bps: i32,
    pub attested_at: i64,
}

#[account]
#[derive(InitSpace)]
pub struct Decision {
    pub agent: Pubkey,
    pub seq: u64,
    pub hash: [u8; 32],
    pub mode: u8,
    pub mint: Pubkey,
    pub committed_at: i64,
    pub status: u8,
    pub outcome: Outcome,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct HealthScore {
    pub mint: Pubkey,
    pub score: u8,
    pub updated_at: i64,
    pub reason_hash: [u8; 32],
    pub updater: Pubkey,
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
    pub finalized: bool,
    pub bump: u8,
}

// ---------------- konteks ----------------

#[derive(Accounts)]
pub struct InitAgent<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + Agent::INIT_SPACE,
        seeds = [b"agent", authority.key().as_ref()],
        bump
    )]
    pub agent: Account<'info, Agent>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AgentAuthority<'info> {
    #[account(mut, seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(seq: u64)]
pub struct CommitDecision<'info> {
    #[account(mut, seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    #[account(
        init,
        payer = authority,
        space = 8 + Decision::INIT_SPACE,
        seeds = [b"decision", agent.key().as_ref(), &seq.to_le_bytes()],
        bump
    )]
    pub decision: Account<'info, Decision>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(seq: u64)]
pub struct AttestOutcome<'info> {
    #[account(mut, seeds = [b"agent", authority.key().as_ref()], bump = agent.bump, has_one = authority)]
    pub agent: Account<'info, Agent>,
    #[account(
        mut,
        seeds = [b"decision", agent.key().as_ref(), &seq.to_le_bytes()],
        bump = decision.bump,
        has_one = agent
    )]
    pub decision: Account<'info, Decision>,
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
        seeds = [b"health", mint.as_ref()],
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
    #[account(
        mut,
        seeds = [b"rescue", agent.key().as_ref(), &seq.to_le_bytes()],
        bump = rescue.bump,
        has_one = agent
    )]
    pub rescue: Account<'info, Rescue>,
    pub authority: Signer<'info>,
}

// ---------------- event ----------------

#[event]
pub struct AgentInitialized { pub agent: Pubkey, pub authority: Pubkey, pub preset: u8 }
#[event]
pub struct StatusChanged { pub agent: Pubkey, pub status: u8 }
#[event]
pub struct DecisionCommitted { pub agent: Pubkey, pub seq: u64, pub hash: [u8; 32], pub mode: u8, pub mint: Pubkey, pub committed_at: i64 }
#[event]
pub struct OutcomeAttested { pub agent: Pubkey, pub seq: u64, pub swap_sig: [u8; 64], pub price_in: u64, pub price_out: u64, pub size: u64, pub pnl_bps: i32, pub attested_at: i64 }
#[event]
pub struct HealthUpdated { pub mint: Pubkey, pub score: u8, pub reason_hash: [u8; 32], pub updated_at: i64 }
#[event]
pub struct RescueRecorded { pub agent: Pubkey, pub seq: u64, pub mint: Pubkey, pub liq_before: u64, pub liq_after: u64, pub exit_price: u64, pub recorded_at: i64 }
#[event]
pub struct RescueFinalized { pub agent: Pubkey, pub seq: u64, pub price_after_1h: u64 }

// ---------------- error ----------------

#[error_code]
pub enum LedgerError {
    #[msg("Preset tidak valid (0=safe, 1=balanced, 2=aggressive)")]
    InvalidPreset,
    #[msg("Status tidak valid")]
    InvalidStatus,
    #[msg("Mode tidak valid")]
    InvalidMode,
    #[msg("Skor harus 0-100")]
    InvalidScore,
    #[msg("Agent sedang halt")]
    AgentHalted,
    #[msg("seq harus berurutan tanpa lompatan")]
    SeqOutOfOrder,
    #[msg("Decision sudah di-attest")]
    AlreadyAttested,
    #[msg("Attest tidak boleh sebelum commit")]
    AttestBeforeCommit,
    #[msg("Rescue sudah difinalisasi")]
    AlreadyFinalized,
    #[msg("Finalisasi rescue minimal 1 jam setelah dicatat")]
    TooEarly,
    #[msg("Bukan updater skor ini")]
    Unauthorized,
    #[msg("Overflow")]
    Overflow,
}
