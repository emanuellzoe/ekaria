import { z } from "zod";
import { homedir } from "node:os";

const schema = z.object({
  RUN_MODE: z.enum(["dry", "paper", "live"]).default("paper"),
  PRESET: z.enum(["safe", "balanced", "aggressive"]).default("safe"),
  CYCLE_MINUTES: z.coerce.number().positive().default(5),
  COINGECKO_PLAN: z.enum(["pro", "demo"]).default("pro"),
  COINGECKO_API_KEY: z.string().default(""),
  ANTHROPIC_API_KEY: z.string().default(""),
  CLAUDE_MODEL: z.string().default("claude-sonnet-5-5"),
  CLAUDE_TIMEOUT_MS: z.coerce.number().default(20_000),
  SOLANA_RPC_MAINNET: z.string().url().default("https://api.mainnet-beta.solana.com"),
  SOLANA_RPC_DEVNET: z.string().url().default("https://api.devnet.solana.com"),
  OPERATOR_KEYPAIR_PATH: z.string().default("~/.config/solana/ekaria-operator.json"),
  LEDGER_PROGRAM_ID: z.string().default(""),
  JUPITER_API_BASE: z.string().url().default("https://lite-api.jup.ag/swap/v1"),
  JUPITER_API_KEY: z.string().default(""),
  LIVE_CAPITAL_USD: z.coerce.number().positive().default(50),
  API_PORT: z.coerce.number().default(8787),
  DB_PATH: z.string().default("./data/ekaria.db"),
  TELEGRAM_BOT_TOKEN: z.string().default(""),
  TELEGRAM_CHAT_ID: z.string().default(""),
});

const parsed = schema.parse(process.env);

export const config = {
  ...parsed,
  OPERATOR_KEYPAIR_PATH: parsed.OPERATOR_KEYPAIR_PATH.replace(/^~/, homedir()),
  /** paper commit ke devnet, live ke mainnet, dry tidak menyentuh jaringan. */
  ledgerRpc: parsed.RUN_MODE === "live" ? parsed.SOLANA_RPC_MAINNET : parsed.SOLANA_RPC_DEVNET,
};

export type Config = typeof config;
