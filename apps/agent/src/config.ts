import { z } from "zod";
import { homedir } from "node:os";

const schema = z.object({
  RUN_MODE: z.enum(["dry", "paper", "live"]).default("paper"),
  PRESET: z.enum(["safe", "balanced", "aggressive"]).default("safe"),
  CYCLE_MINUTES: z.coerce.number().positive().default(5),
  /** every_cycle: setiap siklus di-commit (track record penuh). trades_only: hanya siklus yang trade (hemat rent di mainnet). */
  // "COMMIT_POLICY=" kosong di .env berarti pakai default.
  COMMIT_POLICY: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["every_cycle", "trades_only"]).optional()),
  COINGECKO_PLAN: z.enum(["pro", "demo"]).default("pro"),
  COINGECKO_API_KEY: z.string().default(""),
  /** Otak AI agent. Semua opsi punya tier gratis; "none" = hanya logika deterministik. */
  LLM_PROVIDER: z.enum(["gemini", "groq", "openrouter", "ollama", "none"]).default("ollama"),
  LLM_MODEL: z.string().default(""), // kosong = model default penyedia
  LLM_BASE_URL: z.string().default(""), // kosong = URL default penyedia
  LLM_TIMEOUT_MS: z.coerce.number().default(60_000),
  GEMINI_API_KEY: z.string().default(""),
  GROQ_API_KEY: z.string().default(""),
  OPENROUTER_API_KEY: z.string().default(""),
  SOLANA_RPC_MAINNET: z.string().url().default("https://api.mainnet-beta.solana.com"),
  SOLANA_RPC_DEVNET: z.string().url().default("https://api.devnet.solana.com"),
  OPERATOR_KEYPAIR_PATH: z.string().default("~/.config/solana/ekaria-operator.json"),
  LEDGER_PROGRAM_ID: z.string().default(""),
  JUPITER_API_BASE: z.string().url().default("https://lite-api.jup.ag/swap/v1"),
  JUPITER_API_KEY: z.string().default(""),
  LIVE_CAPITAL_USD: z.coerce.number().positive().default(50),
  API_PORT: z.coerce.number().default(8787),
  API_HOST: z.string().default("127.0.0.1"),
  DB_PATH: z.string().default("./data/ekaria.db"),
  TELEGRAM_BOT_TOKEN: z.string().default(""),
  TELEGRAM_CHAT_ID: z.string().default(""),
});

const parsed = schema.parse(process.env);

export const config = {
  ...parsed,
  // Default: devnet (paper) gratis → commit tiap siklus; mainnet (live) → hanya saat trade.
  COMMIT_POLICY: parsed.COMMIT_POLICY ?? (parsed.RUN_MODE === "live" ? "trades_only" : "every_cycle"),
  OPERATOR_KEYPAIR_PATH: parsed.OPERATOR_KEYPAIR_PATH.replace(/^~/, homedir()),
  /** paper commit ke devnet, live ke mainnet, dry tidak menyentuh jaringan. */
  ledgerRpc: parsed.RUN_MODE === "live" ? parsed.SOLANA_RPC_MAINNET : parsed.SOLANA_RPC_DEVNET,
};

export type Config = typeof config;
