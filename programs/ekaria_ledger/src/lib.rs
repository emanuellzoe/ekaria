//! ekaria_ledger v2: ledger keputusan agent yang murah dan tahan manipulasi.
//!
//! Desain biaya: keputusan TIDAK disimpan sebagai akun per keputusan (rent ~0,0024 SOL tiap akun).
//! Setiap commit melipat hash keputusan ke dalam satu rantai hash (`Agent.head`) dan memancarkan event.
//! Biaya per commit = biaya transaksi saja (~0,000005 SOL), state on-chain tetap O(1).
//!
//!   head_baru = sha256(head_lama || seq (u64 LE) || hash_keputusan)
//!
//! Siapa pun bisa menghitung ulang rantai dari seluruh JSON keputusan dan mencocokkannya dengan
//! `Agent.head`: keputusan yang dihapus, diubah, atau diubah urutannya langsung ketahuan.
//!
//! Model kepercayaan:
//! - Program tidak menyimpan dana apa pun (tidak ada transfer/CPI token) → tidak ada dana yang bisa dicuri.
//! - Semua instruksi tulis hanya bisa dipanggil `authority` (wallet operator) untuk PDA miliknya sendiri.
//! - Angka hasil (harga, pnl) dilaporkan operator; buktinya tanda tangan swap di `swap_sig`
//!   yang bisa dicek siapa pun di explorer.
//!
//! Satuan: harga pico-USD (1e-12) u64, ukuran/likuiditas micro-USD (1e-6) u64, pnl basis poin i32.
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

/// Exit darurat boleh jual TANPA commit lebih dulu, tapi wajib dicatat lewat record_rescue.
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

    /// Catat keputusan SEBELUM eksekusi. Hanya saat agent aktif, seq wajib berurutan.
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

    /// Catat hasil eksekusi. Hanya untuk keputusan yang sudah di-commit, sekali per keputusan,
    /// dan urutan seq harus naik (tanpa penyimpanan per keputusan: O(1)).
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

    /// Skor kesehatan token, satu akun per (agent, mint). Akun dibuat sekali, update berikutnya
    /// hanya biaya transaksi. Agent lain tidak bisa menyentuh akun ini (seed memuat agent).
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

    /// Catat exit darurat (rug shield / kill switch). Sengaja tetap bisa saat halt.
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

    /// Harga 1 jam setelah exit, untuk menunjukkan apakah exit menyelamatkan dana. Sekali saja.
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

// ---------------- akun ----------------

#[account]
#[derive(InitSpace)]
pub struct Agent {
    pub authority: Pubkey,
    pub preset: u8,
    pub status: u8,
    pub commit_count: u64,
    pub attest_count: u64,
    /// seq terkecil yang masih boleh di-attest (menjamin attest sekali per keputusan).
    pub next_attest_seq: u64,
    pub rescue_count: u64,
    /// Ujung rantai hash semua keputusan.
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

// ---------------- konteks ----------------
// Setiap akun Agent diturunkan dari authority-nya sendiri dan dicek has_one, sehingga
// wallet lain tidak bisa menulis ke ledger milik agent ini.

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

// ---------------- event ----------------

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
    #[msg("Keputusan belum di-commit")]
    NotCommitted,
    #[msg("Keputusan sudah di-attest atau urutan attest mundur")]
    AlreadyAttested,
    #[msg("Rescue sudah difinalisasi")]
    AlreadyFinalized,
    #[msg("Finalisasi rescue minimal 1 jam setelah dicatat")]
    TooEarly,
    #[msg("Jenis exit tidak valid (0=rug shield, 1=kill switch)")]
    InvalidExitKind,
    #[msg("Overflow")]
    Overflow,
}
