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
  /** Model LLM yang memutuskan (null kalau deterministik). */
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

/** Batas yang boleh disetel LLM; di luar ini di-clamp. */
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
  return { regime, mode, params, reason: `Classifier deterministik: regime ${regime}.`, router: "deterministic" };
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
      "Kamu router strategi untuk agent trading token long-tail Solana.",
      "Pilih regime: trend (momentum kuat & searah), range (bolak-balik dalam band), danger (volatilitas ekstrem / sentimen jatuh).",
      "Kamu boleh menyetel parameter dalam batas: takeProfitPct 3–20, stopLossPct 2–8, trailingStopPct 1.5–6, levels 6–10.",
      "Kalau ragu, pilih danger.",
      'Format jawaban: objek JSON datar dengan key "regime" (trend, range, atau danger), "reason" (1 kalimat yang menyebut minimal satu angka dari signals),',
      '"takeProfitPct", "stopLossPct", "trailingStopPct", "levels" (angka). Jangan menyalin data input.',
    ].join(" "),
    JSON.stringify({
      token: input.token,
      price: input.price,
      signals: input.signals,
      deterministicSuggestion: fallback.regime,
    }),
  );

  if (!["trend", "range", "danger"].includes(out.regime) || typeof out.reason !== "string")
    throw new Error("Respons LLM tidak valid");
  // Alasan harus berpijak pada data: minimal menyebut satu angka. Kalimat generik ditolak.
  if (!/\d/.test(out.reason)) throw new Error("Alasan LLM tidak menyebut data");
  for (const value of [out.takeProfitPct, out.stopLossPct, out.trailingStopPct, out.levels]) {
    if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value)))
      throw new Error("Parameter LLM tidak valid");
  }
  // LLM tidak boleh "melunakkan" danger dari classifier deterministik.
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
      log.warn("LLM gagal/timeout, pakai deterministik", String(e));
    }
  }

  const prev = lastSwitch.get(input.token);
  const now = Date.now();
  if (prev && prev.mode !== result.mode && result.mode !== "halt" && now - prev.at < GLOBAL_RULES.modeHysteresisMs) {
    // Tahan mode lama; ganti hanya kalau ke Halt.
    log.info("hysteresis: tahan mode", { token: input.token, keep: prev.mode, wanted: result.mode });
    return { ...deterministicFor(prev.mode, input), reason: `Hysteresis: tetap ${prev.mode} (< 30 menit sejak ganti).` };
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
