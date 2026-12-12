import { Connection, Keypair } from "@solana/web3.js";
import {
  CANDLE_SEC,
  FORECAST_LEN,
  FORECAST_MODEL,
  forecastNext,
  MIN_LEAD_SEC,
  GLOBAL_RULES,
  PRESETS,
  RUG_SHIELD,
  isLongTailCandidate,
  type Candle,
  type Decision,
  type DecisionInputs,
  type GridParams,
  type HealthResult,
  type OrderPlan,
  type Outcome,
  type PoolSnapshot,
  type RescueEvent,
  type TrendParams,
} from "@ekaria/shared";
import { config } from "./config.js";
import { logger } from "./log.js";
import { store } from "./db/store.js";
import * as cg from "./market-data/coingecko.js";
import { explain, isRejected, scorePool } from "./health-gate/index.js";
import { computeSignals } from "./regime-brain/indicators.js";
import { route, type RouteResult } from "./regime-brain/router.js";
import { gridOrders, trendOrders, type OrderIntent, type Position } from "./strategies/index.js";
import { check, drawdownPct, type RiskState } from "./risk/guard.js";
import { execute, probeImpactPct, type Fill } from "./executor/index.js";
import { createLedger, forecastMemo, loadKeypair, type ExitKind, type Ledger } from "./proof/ledger.js";
import { RugShield, type TriggerEvent } from "./rug-shield/monitor.js";

const log = logger("agent");
const SWAP_COST_BPS = 30; // perkiraan fee pool + priority fee
const TREND_ENTRY_THRESHOLD = 0.75;

const isTrend = (p: unknown): p is TrendParams => !!p && typeof p === "object" && "entryThreshold" in p;
const isGrid = (p: unknown): p is GridParams => !!p && typeof p === "object" && "levels" in p;

/**
 * Flow of one decision (per token):
 *   data → Health Gate → Regime Brain → rencana order → risk → COMMIT (input + order) → eksekusi → ATTEST
 *
 * Aturan antar-fitur (lihat docs/DECISIONS.md):
 *  - A position is managed by the strategy that opened it; a new mode only applies to new positions.
 *  - A position whose score drops below the preset minimum is closed (normal slippage).
 *  - Rug Shield and the kill switch sell WITHOUT a commit, then record it on-chain (record_rescue).
 *  - A token that was ever rescued is blacklisted permanently.
 */
export class Agent {
  readonly ledger: Ledger;
  readonly shield: RugShield;
  readonly preset = PRESETS[config.PRESET];
  readonly risk: RiskState;
  private conn: Connection | undefined;
  private signer: Keypair | undefined;
  private cashUsd: number;
  private running = false;
  private cycling = false;
  private timer: NodeJS.Timeout | null = null;
  private seq = 0;
  /** Last health score written on-chain, per mint. */
  private onchainHealth = new Map<string, number>();
  private dayKey = "";
  lastCycleAt = 0;
  lastError: string | null = null;
  lastMode: { token: string; mode: string; reason: string; router: string } | null = null;
  private pools = new Map<string, PoolSnapshot>(); // mint -> pool terbaru

  constructor() {
    this.ledger = createLedger();
    this.shield = new RugShield((e) => this.rescue(e));
    this.cashUsd = Number(store.get("cashUsd") ?? config.LIVE_CAPITAL_USD);
    const positions = new Map<string, Position>(JSON.parse(store.get("positions") ?? "[]"));
    this.risk = {
      preset: config.PRESET,
      equityUsd: this.cashUsd,
      peakEquityUsd: Number(store.get("peakEquityUsd") ?? this.cashUsd),
      positions,
      tradesToday: 0,
      startedAt: Date.now(),
      failedSwaps: new Map(),
      blacklist: store.blacklisted(),
      halted: store.get("halted") === "1",
    };
    if (config.RUN_MODE === "live") {
      this.conn = new Connection(config.SOLANA_RPC_MAINNET, "confirmed");
      this.signer = loadKeypair();
    }
  }

  async init() {
    await this.ledger.ensureAgent(config.PRESET);
    this.seq = await this.ledger.nextSeq();
    for (const p of this.risk.positions.values()) this.shield.watch(p.pool, p.mint, 0, p.entryPrice);
    this.shield.start();
    log.info("ready", {
      mode: config.RUN_MODE,
      preset: config.PRESET,
      ledger: this.ledger.kind,
      commitPolicy: config.COMMIT_POLICY,
      seq: this.seq,
      blacklist: this.risk.blacklist.size,
    });
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.risk.halted = false;
    store.set("halted", "0");
    void this.cycle();
    this.timer = setInterval(() => void this.cycle(), config.CYCLE_MINUTES * 60_000);
  }

  stop() {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Kill switch: sell everything to USDC (no commit), record each exit on-chain, then halt. */
  async kill() {
    this.stop();
    this.risk.halted = true;
    store.set("halted", "1");
    for (const p of [...this.risk.positions.values()]) {
      try {
        const pool = this.pools.get(p.mint) ?? (await cg.pool(p.pool));
        const fill = await this.emergencyExit(p, pool.priceUsd, "kill-switch");
        if (fill) await this.recordExit("kill_switch", p, pool.liquidityUsd, pool.liquidityUsd, fill.priceUsd, "kill_switch");
      } catch (e) {
        log.error("kill switch: sell failed", { mint: p.mint, err: String(e) });
      }
    }
    await this.ledger.setStatus(true).catch((e) => log.error("set_status failed", String(e)));
  }

  status() {
    this.markToMarket();
    const counts = store.countDecisions();
    return {
      running: this.running,
      halted: this.risk.halted,
      runMode: config.RUN_MODE,
      preset: config.PRESET,
      ledger: this.ledger.kind,
      commitPolicy: config.COMMIT_POLICY,
      seq: this.seq,
      commits: counts.n,
      attests: counts.a ?? 0,
      cashUsd: this.cashUsd,
      equityUsd: this.risk.equityUsd,
      peakEquityUsd: this.risk.peakEquityUsd,
      drawdownPct: drawdownPct(this.risk),
      tradesToday: this.risk.tradesToday,
      blacklisted: this.risk.blacklist.size,
      positions: [...this.risk.positions.values()].map((p) => {
        const px = this.pools.get(p.mint)?.priceUsd ?? p.entryPrice;
        return { ...p, priceUsd: px, valueUsd: p.qty * px, pnlPct: ((px - p.entryPrice) / p.entryPrice) * 100 };
      }),
      lastMode: this.lastMode,
      lastCycleAt: this.lastCycleAt,
      lastError: this.lastError,
      watched: this.shield.watched(),
    };
  }

  // ------------------------------------------------------------------ cycle

  async cycle() {
    if (this.cycling || !this.running) return;
    this.cycling = true;
    try {
      this.rollDay();
      await this.runCycle();
      this.lastError = null;
    } catch (e) {
      this.lastError = String(e);
      log.error("cycle failed", this.lastError);
    } finally {
      this.lastCycleAt = Date.now();
      this.cycling = false;
    }
  }

  private async runCycle() {
    // 1. market-data
    const [candidates, global] = await Promise.all([
      cg.candidatePools(3),
      cg.globalMarket().catch(() => ({ mcapChange24hPct: 0, btcDominance: 0 })),
    ]);
    for (const p of candidates) this.pools.set(p.baseMint, p);
    this.markToMarket();

    // 2. health gate: every candidate is scored and stored (feeds the public Token checker)
    const scored: { pool: PoolSnapshot; health: HealthResult }[] = [];
    for (const p of candidates) {
      if (!p.baseMint) continue;
      const h = scorePool(p);
      store.upsertHealth(h, p.name);
      scored.push({ pool: p, health: h });
    }

    // Entry candidates: long-tail (not a major/stable, liquidity in range), above the preset minimum, not blacklisted.
    const eligible = scored
      .filter(
        ({ pool, health }) =>
          !isRejected(health) &&
          health.score >= this.preset.minHealthScore &&
          isLongTailCandidate(pool.baseMint, pool.liquidityUsd, this.preset.minLiquidityUsd) &&
          !this.risk.blacklist.has(pool.baseMint),
      )
      .sort((a, b) => b.health.score - a.health.score);
    log.info("health gate", { scored: scored.length, passed: eligible.length });

    // 3. targets: held positions first, then the best candidates for the free slots
    const targets: { pool: PoolSnapshot; health: HealthResult }[] = [];
    for (const pos of this.risk.positions.values()) {
      const pool = this.pools.get(pos.mint) ?? (await cg.pool(pos.pool));
      this.pools.set(pos.mint, pool);
      targets.push({ pool, health: scorePool(pool) });
    }
    const slots = Math.max(0, this.preset.maxConcurrentTokens - this.risk.positions.size);
    for (const c of eligible) {
      if (targets.length >= this.risk.positions.size + slots) break;
      if (!this.risk.positions.has(c.pool.baseMint)) targets.push(c);
    }

    if (targets.length === 0) {
      // Still record a Halt decision so the track record has no gaps.
      const top = [...scored].sort((a, b) => b.health.score - a.health.score)[0];
      if (top) await this.decide(top.pool, top.health, global.mcapChange24hPct, "No long-tail token passed the Health Gate.");
    } else {
      for (const t of targets) await this.decide(t.pool, t.health, global.mcapChange24hPct, null);
    }
    this.persist();
  }

  private async decide(pool: PoolSnapshot, health0: HealthResult, globalChg: number, forceHaltReason: string | null) {
    const mint = pool.baseMint;
    const health = await explain(pool, health0);
    store.upsertHealth(health, pool.name);
    // Write to chain only when the score changed (saves transaction fees).
    if (this.onchainHealth.get(mint) !== health.score) {
      const hsSig = await this.ledger.updateHealth(mint, health.score, health.reason).catch((e) => {
        log.warn("update_health failed", String(e));
        return null;
      });
      if (hsSig) {
        this.onchainHealth.set(mint, health.score);
        store.upsertHealth(health, pool.name, hsSig);
      }
    }

    // Regime Brain
    const candles: Candle[] = await cg.ohlcv(pool.address, "minute", 5, 200).catch(() => []);
    const signals = computeSignals(candles, pool.priceChange24hPct, globalChg);
    const routed: RouteResult =
      forceHaltReason || !signals
        ? { regime: "danger", mode: "halt", params: null, reason: forceHaltReason ?? "Not enough candle data yet.", router: "deterministic" }
        : await route({
            token: mint,
            price: pool.priceUsd,
            signals,
            slippageBps: this.preset.maxSlippageBps,
            swapCostBps: SWAP_COST_BPS,
            entryThreshold: TREND_ENTRY_THRESHOLD,
          });
    this.lastMode = { token: pool.name, mode: routed.mode, reason: routed.reason, router: routed.router };

    // Order plan
    const { order: planned, note } = this.plan(pool, health, routed, signals);

    // Risk check runs before the commit, so the committed order is the one that will actually execute
    let order: OrderIntent | null = null;
    let riskNote = note;
    if (planned) {
      const impact =
        planned.side === "buy" && config.RUN_MODE !== "dry"
          ? await probeImpactPct(planned.mint, planned.sizeUsd, this.preset.maxSlippageBps)
          : 0;
      const v = check(this.risk, planned, { healthScore: health.score, liquidityUsd: pool.liquidityUsd, priceImpactPct: impact, committed: true });
      if (v.ok) {
        order = v.order;
        if (v.note) riskNote = v.note;
      } else {
        riskNote = `risk rejected: ${v.reason}`;
        log.info("order rejected by risk", { mint, reason: v.reason });
      }
    }

    if (!order && config.COMMIT_POLICY === "trades_only") return; // saves fees on mainnet

    // Commit: the hash covers the input data and the order about to execute
    const inputs: DecisionInputs = {
      source: "coingecko",
      pool: {
        address: pool.address,
        priceUsd: pool.priceUsd,
        liquidityUsd: pool.liquidityUsd,
        volume24hUsd: pool.volume24hUsd,
        priceChange24hPct: pool.priceChange24hPct,
        buys24h: pool.buys24h,
        sells24h: pool.sells24h,
        fetchedAt: pool.fetchedAt,
      },
      health: { score: health.score, factors: health.factors },
      signals,
      lastCandleT: candles.at(-1)?.t ?? null,
      candles: candles.length,
    };
    const orderPlan: OrderPlan | null = order
      ? { side: order.side, sizeUsd: order.sizeUsd, qty: order.qty, reason: order.reason, strategy: order.strategy }
      : null;
    const decision: Decision = {
      agent: this.ledger.kind,
      seq: this.seq,
      mode: routed.mode,
      regime: routed.regime,
      token: mint,
      pool: pool.address,
      params: routed.params,
      reason: [health.reason, routed.reason, riskNote].filter(Boolean).join(" | "),
      router: routed.router,
      model: routed.model ?? null,
      inputs,
      order: orderPlan,
      forecast: (() => {
        // The same regime and signals the agent just acted on drive its candle call.
        const fc = signals ? forecastNext(candles, Math.floor(Date.now() / 1000), { regime: routed.regime, signals }, FORECAST_LEN, MIN_LEAD_SEC) : null;
        return fc ? { model: FORECAST_MODEL, timeframeSec: CANDLE_SEC, regime: routed.regime, candles: fc } : null;
      })(),
      timestamp: Date.now(),
    };
    try {
      const { hash, sig } = await this.ledger.commit(decision, forecastMemo(decision, pool.name));
      store.saveDecision(decision, hash, sig);
      this.seq++;
    } catch (e) {
      log.error("commit failed, no trade", String(e));
      return;
    }

    // Execution
    const pos = this.risk.positions.get(mint);
    const fill = order ? await this.fill(order, pool, this.preset.maxSlippageBps) : null;

    // Attest (always, including cycles without a trade)
    const outcome: Outcome = {
      seq: decision.seq,
      swapSig: fill?.swapSig ?? null,
      side: fill?.side ?? "none",
      priceIn: pos?.entryPrice ?? fill?.priceUsd ?? pool.priceUsd,
      priceOut: fill?.priceUsd ?? pool.priceUsd,
      sizeUsd: fill?.sizeUsd ?? 0,
      pnlBps: fill?.side === "sell" && pos ? Math.round(((fill.priceUsd - pos.entryPrice) / pos.entryPrice) * 10_000) : 0,
      simulated: fill?.simulated ?? config.RUN_MODE !== "live",
    };
    try {
      const sig = await this.ledger.attest(outcome);
      store.attest(decision.seq, outcome, sig);
    } catch (e) {
      log.error("attest failed", String(e));
    }
  }

  /** Choose the order for one token. An open position is managed by the strategy that opened it. */
  private plan(
    pool: PoolSnapshot,
    health: HealthResult,
    routed: RouteResult,
    signals: ReturnType<typeof computeSignals>,
  ): { order: OrderIntent | null; note: string | null } {
    const mint = pool.baseMint;
    const pos = this.risk.positions.get(mint);
    const budget = (this.risk.equityUsd * this.preset.maxPositionPct) / 100;
    const exit = (reason: string): OrderIntent => ({ side: "sell", mint, pool: pool.address, sizeUsd: 0, qty: pos!.qty, reason, strategy: "exit" });

    if (pos) {
      if (health.score < this.preset.minHealthScore)
        return { order: exit(`health score ${health.score} below the preset minimum ${this.preset.minHealthScore}, closing position`), note: null };
      if (routed.mode === "halt") return { order: exit("danger regime → halt, closing position"), note: null };
      if (pos.mode === "trend" && isTrend(pos.params)) {
        const o = trendOrders(mint, pool.address, pool.priceUsd, signals, pos.params, budget, pos)[0] ?? null;
        return { order: o, note: routed.mode !== "trend" ? `trend position stays managed by Trend (current regime: ${routed.mode})` : null };
      }
      if (pos.mode === "grid" && isGrid(pos.params)) {
        const o = gridOrders(mint, pool.address, pool.priceUsd, pos.params, budget, pos)[0] ?? null;
        return { order: o, note: routed.mode !== "grid" ? `grid position stays managed by Grid (current regime: ${routed.mode})` : null };
      }
      return { order: exit("unknown position parameters, closing"), note: null };
    }

    if (this.risk.blacklist.has(mint)) return { order: null, note: "token is on the Rug Shield blacklist" };
    if (routed.mode === "trend" && isTrend(routed.params)) {
      return { order: trendOrders(mint, pool.address, pool.priceUsd, signals, routed.params, budget, undefined)[0] ?? null, note: null };
    }
    if (routed.mode === "grid" && isGrid(routed.params)) {
      if (config.RUN_MODE === "live" && !GLOBAL_RULES.gridEnabledLive)
        return { order: null, note: "Grid is disabled in live mode (small capital, fixed cost per swap)" };
      return { order: gridOrders(mint, pool.address, pool.priceUsd, routed.params, budget, undefined)[0] ?? null, note: null };
    }
    return { order: null, note: null };
  }

  private async fill(o: OrderIntent, pool: PoolSnapshot, slippageBps: number): Promise<Fill | null> {
    try {
      const f = await execute(config.RUN_MODE, o, pool.priceUsd, slippageBps, { conn: this.conn, signer: this.signer });
      this.applyFill(f, pool, o);
      return f;
    } catch (e) {
      log.error("swap failed", { mint: o.mint, err: String(e) });
      this.risk.failedSwaps.set(o.mint, Date.now());
      return null;
    }
  }

  private applyFill(f: Fill, pool: PoolSnapshot, o: OrderIntent) {
    this.risk.tradesToday++;
    const pos = this.risk.positions.get(f.mint);
    if (f.side === "buy") {
      this.cashUsd -= f.sizeUsd;
      if (pos) {
        const qty = pos.qty + f.qty;
        pos.entryPrice = (pos.costUsd + f.sizeUsd) / qty;
        pos.qty = qty;
        pos.costUsd += f.sizeUsd;
        if (o.gridLevel !== undefined) pos.gridFilled = [...(pos.gridFilled ?? []), o.gridLevel];
      } else {
        const mode = o.strategy === "grid" ? "grid" : "trend";
        this.risk.positions.set(f.mint, {
          mint: f.mint,
          pool: pool.address,
          qty: f.qty,
          entryPrice: f.priceUsd,
          peakPrice: f.priceUsd,
          costUsd: f.sizeUsd,
          openedAt: Date.now(),
          mode,
          params: o.params!,
          gridFilled: o.gridLevel !== undefined ? [o.gridLevel] : undefined,
        });
        this.shield.watch(pool.address, f.mint, pool.liquidityUsd, f.priceUsd);
      }
    } else if (pos) {
      this.cashUsd += f.sizeUsd;
      pos.qty -= f.qty;
      pos.costUsd = pos.qty * pos.entryPrice;
      if (o.gridLevel !== undefined) pos.gridFilled = (pos.gridFilled ?? []).filter((l) => l !== o.gridLevel);
      if (pos.qty <= 1e-12) {
        this.risk.positions.delete(f.mint);
        this.shield.unwatch(pos.pool);
      }
    }
    this.markToMarket();
    this.persist();
  }

  /** Sell the whole position with emergency slippage. Skips risk and commit. */
  private async emergencyExit(p: Position, price: number, reason: string): Promise<Fill | null> {
    const pool = this.pools.get(p.mint) ?? (await cg.pool(p.pool));
    log.warn("emergency exit", { mint: p.mint, reason });
    const o: OrderIntent = { side: "sell", mint: p.mint, pool: p.pool, sizeUsd: 0, qty: p.qty, reason, strategy: "exit" };
    return this.fill(o, { ...pool, priceUsd: price }, GLOBAL_RULES.emergencySlippageBps);
  }

  // ------------------------------------------------------------------ rug shield

  private async rescue(e: TriggerEvent) {
    const p = this.risk.positions.get(e.mint);
    if (!p) return;
    // Rug Shield overrides the Regime Brain: sell immediately, 5% slippage, no commit first.
    const fill = await this.emergencyExit(p, e.priceUsd, `rug-shield: ${e.detail}`);
    if (!fill) throw new Error("emergency exit failed");

    if (RUG_SHIELD.blacklistAfterRescue) {
      this.risk.blacklist.add(e.mint);
      store.blacklist(e.mint, `${e.trigger}: ${e.detail}`);
    }
    const ev = await this.recordExit("rug_shield", p, e.liqBefore, e.liqAfter, fill.priceUsd, e.trigger);

    // Price one hour later, to measure the funds saved.
    setTimeout(async () => {
      try {
        const snap = await cg.pool(e.pool);
        await this.ledger.finalizeRescue(ev.seq, snap.priceUsd);
        store.saveRescue({ ...ev, priceAfter1h: snap.priceUsd });
      } catch (err) {
        log.error("finalize_rescue failed", String(err));
      }
    }, 61 * 60_000).unref();
  }

  private async recordExit(
    kind: ExitKind,
    p: Position,
    liqBefore: number,
    liqAfter: number,
    exitPrice: number,
    trigger: RescueEvent["trigger"],
  ): Promise<RescueEvent> {
    const seq = await this.ledger.nextRescueSeq();
    const txSig = await this.ledger.recordRescue(seq, p.mint, liqBefore, liqAfter, exitPrice, kind).catch((err) => {
      log.error("record_rescue failed", String(err));
      return null;
    });
    const ev: RescueEvent = {
      seq,
      mint: p.mint,
      pool: p.pool,
      trigger,
      liqBefore,
      liqAfter,
      exitPrice,
      priceAfter1h: null,
      timestamp: Date.now(),
      txSig,
    };
    store.saveRescue(ev);
    return ev;
  }

  // ------------------------------------------------------------------ util

  private markToMarket() {
    let value = this.cashUsd;
    for (const p of this.risk.positions.values()) {
      const px = this.pools.get(p.mint)?.priceUsd ?? p.entryPrice;
      p.peakPrice = Math.max(p.peakPrice, px);
      value += p.qty * px;
    }
    this.risk.equityUsd = value;
    this.risk.peakEquityUsd = Math.max(this.risk.peakEquityUsd, value);
  }

  private persist() {
    store.set("cashUsd", String(this.cashUsd));
    store.set("peakEquityUsd", String(this.risk.peakEquityUsd));
    store.set("positions", JSON.stringify([...this.risk.positions.entries()]));
    store.recordEquity(this.risk.equityUsd);
  }

  private rollDay() {
    const k = new Date().toISOString().slice(0, 10);
    if (k !== this.dayKey) {
      this.dayKey = k;
      this.risk.tradesToday = 0;
    }
  }
}
