import { GLOBAL_RULES, type GridParams, type Mode, type Regime, type RegimeSignals, type TrendParams } from "@ekaria/shared";
import { askJson, llmEnabled, llmModel } from "../llm.js";
import { logger } from "../log.js";
import { classifyRegime, defaultGridParams, defaultTrendParams, regimeToMode } from "./classify.js";

const log = logger("regime-brain");

export interface RouteResult {
  regime: Regime;
  mode: Mode;
  params: TrendParams | GridParams | null;
  reason: string;
  router: "llm" | "deterministic";
  /** LLM model that decided (null when deterministic). */
  model?: string | null;
}

interface RouteInput {
  token: string;
  price: number;
  signals: RegimeSignals;
  slippageBps: number;
  swapCostBps: number;
  entryThreshold: number;
}

/** Bounds the LLM may tune within; values outside are clamped. */
const BOUNDS = {
  takeProfitPct: [3, 20],
  stopLossPct: [2, 8],
  trailingStopPct: [1.5, 6],
  levels: [6, 10],
} as const;
const clamp = (x: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, x));

function deterministic(input: RouteInput): RouteResult {
  const regime = classifyRegime(input.signals);
  let mode = regimeToMode(regime);
  let params: RouteResult["params"] = null;
  if (mode === "trend") params = defaultTrendParams(input.entryThreshold);
  if (mode === "grid") {
    params = defaultGridParams(input.price, input.signals.bbWidthPct, input.swapCostBps, input.slippageBps);
    if (!params) mode = "halt";
  }
  return { regime, mode, params, reason: `Deterministic classifier: ${regime} regime.`, router: "deterministic" };
}

async function viaLlm(input: RouteInput, fallback: RouteResult): Promise<RouteResult> {
  const out = await askJson<{
    regime: Regime;
    reason: string;
    takeProfitPct?: number;
    stopLossPct?: number;
    trailingStopPct?: number;
    levels?: number;
  }>(
    [
      "You are the strategy router for an agent that trades long-tail Solana tokens.",
      "Choose a regime: trend (strong, one-directional momentum), range (price oscillating inside a band), danger (extreme volatility or falling sentiment).",
      "You may tune parameters within these bounds: takeProfitPct 3–20, stopLossPct 2–8, trailingStopPct 1.5–6, levels 6–10.",
      "If unsure, choose danger.",
      'Answer format: a flat JSON object with keys "regime" (trend, range or danger), "reason" (one English sentence that cites at least one number from signals),',
      '"takeProfitPct", "stopLossPct", "trailingStopPct", "levels" (numbers). Do not copy the input data.',
    ].join(" "),
    JSON.stringify({
      token: input.token,
      price: input.price,
      signals: input.signals,
      deterministicSuggestion: fallback.regime,
    }),
  );

  if (!["trend", "range", "danger"].includes(out.regime) || typeof out.reason !== "string")
    throw new Error("invalid LLM response");
  // The reason must be grounded in data: it must cite at least one number. Generic sentences are rejected.
  if (!/\d/.test(out.reason)) throw new Error("LLM reason cites no data");
  for (const value of [out.takeProfitPct, out.stopLossPct, out.trailingStopPct, out.levels]) {
    if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value)))
      throw new Error("invalid LLM parameters");
  }
  // The LLM may not "soften" a danger verdict from the deterministic classifier.
  const regime: Regime = fallback.regime === "danger" ? "danger" : out.regime;
  let mode = regimeToMode(regime);
  let params: RouteResult["params"] = null;

  if (mode === "trend") {
    const base = defaultTrendParams(input.entryThreshold);
    params = {
      ...base,
      takeProfitPct: clamp(out.takeProfitPct ?? base.takeProfitPct, BOUNDS.takeProfitPct),
      stopLossPct: clamp(out.stopLossPct ?? base.stopLossPct, BOUNDS.stopLossPct),
      trailingStopPct: clamp(out.trailingStopPct ?? base.trailingStopPct, BOUNDS.trailingStopPct),
    };
  } else if (mode === "grid") {
    const g = defaultGridParams(input.price, input.signals.bbWidthPct, input.swapCostBps, input.slippageBps);
    if (!g) mode = "halt";
    else {
      const levels = Math.min(g.levels, Math.round(clamp(out.levels ?? g.levels, BOUNDS.levels)));
      params = { ...g, levels, spacingPct: (g.spacingPct * g.levels) / levels };
    }
  }
  return { regime, mode, params, reason: String(out.reason).slice(0, 280), router: "llm", model: llmModel };
}

// ---- hysteresis per token ----
const lastSwitch = new Map<string, { mode: Mode; at: number }>();

export async function route(input: RouteInput): Promise<RouteResult> {
  const fallback = deterministic(input);
  let result = fallback;
  if (llmEnabled()) {
    try {
      result = await viaLlm(input, fallback);
    } catch (e) {
      log.warn("LLM failed or timed out, using deterministic", String(e));
    }
  }

  const prev = lastSwitch.get(input.token);
  const now = Date.now();
  if (prev && prev.mode !== result.mode && result.mode !== "halt" && now - prev.at < GLOBAL_RULES.modeHysteresisMs) {
    // Keep the previous mode; switch early only to Halt.
    log.info("hysteresis: keeping mode", { token: input.token, keep: prev.mode, wanted: result.mode });
    return { ...deterministicFor(prev.mode, input), reason: `Hysteresis: staying in ${prev.mode} (< 30 minutes since the last switch).` };
  }
  if (!prev || prev.mode !== result.mode) lastSwitch.set(input.token, { mode: result.mode, at: now });
  return result;
}

function deterministicFor(mode: Mode, input: RouteInput): RouteResult {
  const regime: Regime = mode === "trend" ? "trend" : mode === "grid" ? "range" : "danger";
  const params =
    mode === "trend"
      ? defaultTrendParams(input.entryThreshold)
      : mode === "grid"
        ? defaultGridParams(input.price, input.signals.bbWidthPct, input.swapCostBps, input.slippageBps)
        : null;
  return { regime, mode, params, reason: "", router: "deterministic" };
}
