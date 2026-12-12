export type RunMode = "dry" | "paper" | "live";
export type PresetName = "safe" | "balanced" | "aggressive";
export type Regime = "trend" | "range" | "danger";
export type Mode = "trend" | "grid" | "halt";

/** A Solana pool normalized from CoinGecko on-chain data. */
export interface PoolSnapshot {
  address: string;
  name: string;
  baseMint: string;
  quoteMint: string;
  priceUsd: number;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  createdAt: string | null;
  buys24h: number;
  sells24h: number;
  buys5m: number;
  sells5m: number;
  fetchedAt: number;
}

export interface Candle {
  t: number; // unix seconds
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface HealthFactors {
  liquidity: number;
  volumeRatio: number;
  age: number;
  volatility: number;
  flow: number;
}

export interface HealthResult {
  mint: string;
  pool: string;
  score: number; // 0-100
  factors: HealthFactors;
  reason: string;
  updatedAt: number;
}

export interface RegimeSignals {
  emaFast: number;
  emaSlow: number;
  macdHist: number;
  rsi: number;
  bbPosition: number; // 0 = lower band, 1 = upper band
  bbWidthPct: number;
  volatility24hPct: number;
  globalMcapChange24hPct: number;
}

export interface TrendParams {
  entryThreshold: number;
  takeProfitPct: number;
  stopLossPct: number;
  trailingStopPct: number;
}

export interface GridParams {
  levels: number; // 6-10
  lower: number;
  upper: number;
  spacingPct: number;
}

/** Snapshot of the data used to decide, so every number can be traced to its source. */
export interface DecisionInputs {
  source: "coingecko";
  pool: {
    address: string;
    priceUsd: number;
    liquidityUsd: number;
    volume24hUsd: number;
    priceChange24hPct: number;
    buys24h: number;
    sells24h: number;
    fetchedAt: number;
  };
  health: { score: number; factors: HealthFactors };
  signals: RegimeSignals | null;
  lastCandleT: number | null;
  candles: number;
}

export interface OrderPlan {
  side: "buy" | "sell";
  sizeUsd: number;
  qty?: number;
  reason: string;
  strategy: "trend" | "grid" | "exit";
}

/** Full decision content; its hash is what gets committed on-chain. */
export interface Decision {
  agent: string;
  seq: number;
  mode: Mode;
  regime: Regime;
  token: string; // mint
  pool: string;
  params: TrendParams | GridParams | null;
  reason: string;
  router: "llm" | "deterministic";
  /** LLM model that decided, e.g. "llama3.2:3b" (null when deterministic). */
  model?: string | null;
  inputs: DecisionInputs;
  /** Order to execute after the commit (null = no trade). */
  order: OrderPlan | null;
  /** The agent's call on the next 5-minute candles, locked in before they form (Beat the Agent). */
  forecast?: import("./forecast.js").Forecast | null;
  timestamp: number; // unix ms
}

export interface Outcome {
  seq: number;
  swapSig: string | null;
  side: "buy" | "sell" | "none";
  priceIn: number;
  priceOut: number;
  sizeUsd: number;
  pnlBps: number;
  simulated: boolean;
}

export interface RescueEvent {
  seq: number;
  mint: string;
  pool: string;
  trigger: "liquidity_drop" | "health_drop" | "sell_pressure" | "data_unavailable" | "kill_switch";
  /** true = from a replay of historical data, not a live event. Must be shown in the UI. */
  replay?: boolean;
  liqBefore: number;
  liqAfter: number;
  exitPrice: number;
  priceAfter1h: number | null;
  timestamp: number;
  txSig: string | null;
}
