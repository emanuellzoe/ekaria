import type { PresetName } from "./types.js";

export interface Preset {
  maxDrawdownPct: number;
  maxPositionPct: number;
  maxConcurrentTokens: number;
  maxTradesPerDay: number;
  minHealthScore: number;
  minLiquidityUsd: number;
  maxSlippageBps: number;
}

/** Guardrail dari PRD (Aturan produk). Tidak bisa dilewati Claude. */
export const PRESETS: Record<PresetName, Preset> = {
  safe: {
    maxDrawdownPct: 8,
    maxPositionPct: 10,
    maxConcurrentTokens: 2,
    maxTradesPerDay: 10,
    minHealthScore: 75,
    minLiquidityUsd: 250_000,
    maxSlippageBps: 100,
  },
  balanced: {
    maxDrawdownPct: 12,
    maxPositionPct: 20,
    maxConcurrentTokens: 3,
    maxTradesPerDay: 20,
    minHealthScore: 65,
    minLiquidityUsd: 100_000,
    maxSlippageBps: 150,
  },
  aggressive: {
    maxDrawdownPct: 15,
    maxPositionPct: 30,
    maxConcurrentTokens: 4,
    maxTradesPerDay: 30,
    minHealthScore: 60,
    minLiquidityUsd: 50_000,
    maxSlippageBps: 200,
  },
};

/** Aturan yang berlaku di semua preset. */
export const GLOBAL_RULES = {
  rejectBelowScore: 60,
  emergencySlippageBps: 500,
  failedSwapCooldownMs: 30 * 60_000,
  restartCooldownMs: 2 * 60_000,
  modeHysteresisMs: 30 * 60_000,
  maxPriceImpactPct: 2,
  /** Grid butuh banyak swap kecil; dengan modal live $50–100 biaya tetap per swap memakan profit. */
  gridEnabledLive: false,
} as const;

/**
 * Definisi "long-tail" Ekaria: token di luar major & stablecoin,
 * dengan likuiditas di rentang ini. Batas bawah tetap mengikuti preset.
 */
export const LONG_TAIL = {
  maxLiquidityUsd: 2_000_000,
} as const;

/** Token besar / stablecoin / LST yang bukan long-tail. */
export const EXCLUDED_MINTS = new Set<string>([
  "So11111111111111111111111111111111111111112", // wSOL
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", // PYUSD
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
  "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", // JUP
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So", // mSOL
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", // JitoSOL
  "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1", // bSOL
  "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", // cbBTC
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh", // WBTC
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", // WETH
]);

export const isLongTailCandidate = (mint: string, liquidityUsd: number, minLiquidityUsd: number) =>
  !EXCLUDED_MINTS.has(mint) && liquidityUsd >= minLiquidityUsd && liquidityUsd <= LONG_TAIL.maxLiquidityUsd;

/** Trigger Rug Shield (angka awal, disetel ulang hari ke-6). */
export const RUG_SHIELD = {
  liquidityDropPct: 30,
  liquidityWindowMs: 5 * 60_000,
  healthFloor: 40,
  sellShare: 0.8,
  sellWindowMs: 5 * 60_000,
  maxConsecutiveFetchFailures: 3,
  pollIntervalMs: 30_000,
  /** Token yang pernah di-rescue tidak boleh dibeli lagi (permanen). */
  blacklistAfterRescue: true,
} as const;

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const DEVNET_USDC_MINT = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
