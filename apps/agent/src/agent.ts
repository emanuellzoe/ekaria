import { Connection, Keypair } from "@solana/web3.js";
import { GLOBAL_RULES, PRESETS, type Decision, type HealthResult, type Outcome, type PoolSnapshot } from "@ekaria/shared";
import { config } from "./config.js";
import { logger } from "./log.js";
import { store } from "./db/store.js";
import * as cg from "./market-data/coingecko.js";
import { explain, isRejected, scorePool } from "./health-gate/index.js";
import { computeSignals } from "./regime-brain/indicators.js";
import { route } from "./regime-brain/router.js";
import { gridOrders, trendOrders, type OrderIntent, type Position } from "./strategies/index.js";
import { check, drawdownPct, type RiskState } from "./risk/guard.js";
import { execute, probeImpactPct, type Fill } from "./executor/index.js";
import { createLedger, loadKeypair, type Ledger } from "./proof/ledger.js";
import { RugShield, type TriggerEvent } from "./rug-shield/monitor.js";

const log = logger("agent");
const SWAP_COST_BPS = 30; // perkiraan fee pool + priority fee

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
    log.info("siap", { mode: config.RUN_MODE, preset: config.PRESET, ledger: this.ledger.kind, seq: this.seq });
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

  /** Kill-switch: jual semua ke USDC, hentikan loop, set status halt on-chain. */
  async kill() {
    this.stop();
    this.risk.halted = true;
    store.set("halted", "1");
    for (const p of [...this.risk.positions.values()]) {
      try {
        const price = this.pools.get(p.mint)?.priceUsd ?? p.entryPrice;
        await this.closePosition(p, price, GLOBAL_RULES.emergencySlippageBps, "kill-switch");
      } catch (e) {
        log.error("kill-switch: gagal jual", { mint: p.mint, err: String(e) });
      }
    }
    await this.ledger.setStatus(true).catch((e) => log.error("set_status gagal", String(e)));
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
      seq: this.seq,
      commits: counts.n,
      attests: counts.a ?? 0,
      cashUsd: this.cashUsd,
      equityUsd: this.risk.equityUsd,
      peakEquityUsd: this.risk.peakEquityUsd,
      drawdownPct: drawdownPct(this.risk),
      tradesToday: this.risk.tradesToday,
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

  // ------------------------------------------------------------------ siklus

  async cycle() {
    if (this.cycling || !this.running) return;
    this.cycling = true;
    try {
      this.rollDay();
      await this.runCycle();
      this.lastError = null;
    } catch (e) {
      this.lastError = String(e);
      log.error("siklus gagal", this.lastError);
    } finally {
      this.lastCycleAt = Date.now();
      this.cycling = false;
    }
  }

  private async runCycle() {
    // 1. market-data
    const [candidates, global] = await Promise.all([cg.candidatePools(3), cg.globalMarket().catch(() => ({ mcapChange24hPct: 0, btcDominance: 0 }))]);
    for (const p of candidates) this.pools.set(p.baseMint, p);
    this.markToMarket();

    // 2. health-gate (semua kandidat dinilai & disimpan)
    const scored: { pool: PoolSnapshot; health: HealthResult }[] = [];
    for (const p of candidates) {
      if (!p.baseMint) continue;
      const h = scorePool(p);
      store.upsertHealth(h, p.name);
      scored.push({ pool: p, health: h });
    }
    const eligible = scored
      .filter(({ pool, health }) => !isRejected(health) && health.score >= this.preset.minHealthScore && pool.liquidityUsd >= this.preset.minLiquidityUsd)
      .sort((a, b) => b.health.score - a.health.score);
    log.info("health gate", { dinilai: scored.length, lolos: eligible.length });

    // 3. pilih token: posisi yang dipegang dulu, lalu kandidat terbaik
    const targets: { pool: PoolSnapshot; health: HealthResult }[] = [];
    for (const pos of this.risk.positions.values()) {
      const pool = this.pools.get(pos.mint) ?? (await cg.pool(pos.pool));
      targets.push({ pool, health: scorePool(pool) });
    }
    const slots = this.preset.maxConcurrentTokens - this.risk.positions.size;
    for (const c of eligible) {
      if (targets.length >= this.risk.positions.size + Math.max(slots, 0)) break;
      if (!this.risk.positions.has(c.pool.baseMint)) targets.push(c);
    }
    if (targets.length === 0) {
      // Tetap commit keputusan Halt supaya track record tidak bolong.
      const top = scored.sort((a, b) => b.health.score - a.health.score)[0];
      if (top) await this.decide(top.pool, top.health, global.mcapChange24hPct, true);
      return;
    }
    for (const t of targets) await this.decide(t.pool, t.health, global.mcapChange24hPct, false);
    this.persist();
  }

  private async decide(pool: PoolSnapshot, health0: HealthResult, globalChg: number, forceHalt: boolean) {
    const health = await explain(pool, health0);
    store.upsertHealth(health, pool.name);
    const hsSig = await this.ledger.updateHealth(health.mint, health.score, health.reason).catch((e) => {
      log.warn("update_health gagal", String(e));
      return null;
    });
    if (hsSig) store.upsertHealth(health, pool.name, hsSig);

    // 4. regime-brain
    const candles = await cg.ohlcv(pool.address, "minute", 5, 200).catch(() => []);
    const signals = computeSignals(candles, pool.priceChange24hPct, globalChg);
    const routed =
      forceHalt || !signals
        ? { regime: "danger" as const, mode: "halt" as const, params: null, reason: forceHalt ? "Tidak ada token lolos Health Gate." : "Data candle belum cukup.", router: "deterministic" as const }
        : await route({ token: pool.baseMint, price: pool.priceUsd, signals, slippageBps: this.preset.maxSlippageBps, swapCostBps: SWAP_COST_BPS, entryThreshold: 0.75 });
    this.lastMode = { token: pool.name, mode: routed.mode, reason: routed.reason, router: routed.router };

    // 5. proof: commit sebelum trade
    const decision: Decision = {
      agent: this.ledger.kind,
      seq: this.seq,
      mode: routed.mode,
      regime: routed.regime,
      token: pool.baseMint,
      pool: pool.address,
      params: routed.params,
      reason: `${health.reason} | ${routed.reason}`,
      router: routed.router,
      timestamp: Date.now(),
    };
    let committed = false;
    try {
      const { hash, sig } = await this.ledger.commit(decision);
      store.saveDecision(decision, hash, sig);
      committed = true;
      this.seq++;
    } catch (e) {
      log.error("commit gagal, tidak ada trade", String(e));
      return;
    }

    // 6. strategies → risk → executor
    const pos = this.risk.positions.get(pool.baseMint);
    const budget = (this.risk.equityUsd * this.preset.maxPositionPct) / 100;
    let orders: OrderIntent[] = [];
    if (routed.mode === "trend" && routed.params && "entryThreshold" in routed.params && signals) {
      orders = trendOrders(pool.baseMint, pool.address, pool.priceUsd, signals, routed.params, budget, pos);
    } else if (routed.mode === "grid" && routed.params && "levels" in routed.params) {
      orders = gridOrders(pool.baseMint, pool.address, pool.priceUsd, routed.params, budget, pos);
    } else if (routed.mode === "halt" && pos) {
      orders = [{ side: "sell", mint: pos.mint, pool: pos.pool, sizeUsd: 0, qty: pos.qty, reason: "regime danger → halt, tutup posisi" }];
    }

    let fill: Fill | null = null;
    const order = orders[0];
    if (order) {
      const impact = order.side === "buy" && config.RUN_MODE !== "dry" ? await probeImpactPct(order.mint, order.sizeUsd, this.preset.maxSlippageBps) : 0;
      const v = check(this.risk, order, { healthScore: health.score, liquidityUsd: pool.liquidityUsd, priceImpactPct: impact, committed });
      if (!v.ok) log.info("order ditolak risk", { mint: order.mint, reason: v.reason });
      else fill = await this.fill(v.order, pool, this.preset.maxSlippageBps);
    }

    // 7. attest (selalu, termasuk siklus tanpa trade)
    const outcome: Outcome = {
      seq: decision.seq,
      swapSig: fill?.swapSig ?? null,
      side: fill?.side ?? "none",
      priceIn: pos?.entryPrice ?? fill?.priceUsd ?? pool.priceUsd,
      priceOut: fill?.priceUsd ?? pool.priceUsd,
      sizeUsd: fill?.sizeUsd ?? 0,
      pnlBps: fill?.side === "sell" && pos ? Math.round(((fill.priceUsd - pos.entryPrice) / pos.entryPrice) * 10_000) : 0,
      simulated: fill?.simulated ?? true,
    };
    try {
      const sig = await this.ledger.attest(outcome);
      store.attest(decision.seq, outcome, sig);
    } catch (e) {
      log.error("attest gagal", String(e));
    }
  }

  private async fill(o: OrderIntent, pool: PoolSnapshot, slippageBps: number): Promise<Fill | null> {
    try {
      const f = await execute(config.RUN_MODE, o, pool.priceUsd, slippageBps, { conn: this.conn, signer: this.signer });
      this.applyFill(f, pool, o);
      return f;
    } catch (e) {
      log.error("swap gagal", { mint: o.mint, err: String(e) });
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
        this.risk.positions.set(f.mint, {
          mint: f.mint, pool: pool.address, qty: f.qty, entryPrice: f.priceUsd, peakPrice: f.priceUsd, costUsd: f.sizeUsd,
          openedAt: Date.now(), mode: o.strategy ?? "trend", gridFilled: o.gridLevel !== undefined ? [o.gridLevel] : undefined,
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

  private async closePosition(p: Position, price: number, slippageBps: number, reason: string): Promise<Fill | null> {
    const pool = this.pools.get(p.mint) ?? (await cg.pool(p.pool));
    log.warn("tutup posisi", { mint: p.mint, reason });
    return this.fill({ side: "sell", mint: p.mint, pool: p.pool, sizeUsd: 0, qty: p.qty, reason }, { ...pool, priceUsd: price }, slippageBps);
  }

  // ------------------------------------------------------------------ rug shield

  private async rescue(e: TriggerEvent) {
    const p = this.risk.positions.get(e.mint);
    if (!p) return;
    // Rug Shield mengalahkan Regime Brain: langsung jual, slippage 5%.
    const fill = await this.closePosition(p, e.priceUsd, GLOBAL_RULES.emergencySlippageBps, `rug-shield: ${e.detail}`);
    if (!fill) throw new Error("exit darurat gagal");

    const seq = await this.ledger.nextRescueSeq();
    const txSig = await this.ledger.recordRescue(seq, e.mint, e.liqBefore, e.liqAfter, fill.priceUsd).catch((err) => {
      log.error("record_rescue gagal", String(err));
      return null;
    });
    const ev = { seq, mint: e.mint, pool: e.pool, trigger: e.trigger, liqBefore: e.liqBefore, liqAfter: e.liqAfter, exitPrice: fill.priceUsd, priceAfter1h: null, timestamp: Date.now(), txSig };
    store.saveRescue(ev);

    // Harga +1 jam untuk menghitung dana yang diselamatkan.
    setTimeout(async () => {
      try {
        const snap = await cg.pool(e.pool);
        await this.ledger.finalizeRescue(seq, snap.priceUsd);
        store.saveRescue({ ...ev, priceAfter1h: snap.priceUsd });
      } catch (err) {
        log.error("finalize_rescue gagal", String(err));
      }
    }, 61 * 60_000).unref();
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
