import { RUG_SHIELD, type PoolSnapshot, type RescueEvent } from "@ekaria/shared";
import * as cg from "../market-data/coingecko.js";
import { scorePool } from "../health-gate/index.js";
import { logger } from "../log.js";

const log = logger("rug-shield");

export type Trigger = RescueEvent["trigger"];

export interface TriggerEvent {
  pool: string;
  mint: string;
  trigger: Trigger;
  liqBefore: number;
  liqAfter: number;
  priceUsd: number;
  detail: string;
}

interface Watch {
  pool: string;
  mint: string;
  history: { t: number; liq: number }[];
  failures: number;
  lastPrice: number;
}

/**
 * Always-on worker. Polls REST every 30 seconds (a CoinGecko WebSocket
 * could plug in here later; the PRD has WS as primary, REST as fallback).
 * Watched pools = pools the agent currently holds.
 */
export class RugShield {
  private watches = new Map<string, Watch>();
  private timer: NodeJS.Timeout | null = null;
  private busy = false;

  constructor(private onTrigger: (e: TriggerEvent) => Promise<void>) {}

  watch(pool: string, mint: string, liq: number, price: number) {
    if (this.watches.has(pool)) return;
    this.watches.set(pool, { pool, mint, history: [{ t: Date.now(), liq }], failures: 0, lastPrice: price });
    log.info("watching pool", { pool, mint });
  }

  unwatch(pool: string) {
    this.watches.delete(pool);
  }

  watched() {
    return [...this.watches.values()].map((w) => ({ pool: w.pool, mint: w.mint }));
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), RUG_SHIELD.pollIntervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Evaluate one snapshot. Exported so replay mode can use it. */
  static evaluate(w: Pick<Watch, "history">, snap: PoolSnapshot, now = Date.now()): { trigger: Trigger; liqBefore: number; detail: string } | null {
    const windowStart = now - RUG_SHIELD.liquidityWindowMs;
    const inWindow = w.history.filter((h) => h.t >= windowStart);
    const maxLiq = Math.max(...inWindow.map((h) => h.liq), snap.liquidityUsd);
    const dropPct = maxLiq > 0 ? ((maxLiq - snap.liquidityUsd) / maxLiq) * 100 : 0;
    if (dropPct > RUG_SHIELD.liquidityDropPct) {
      return { trigger: "liquidity_drop", liqBefore: maxLiq, detail: `liquidity fell ${dropPct.toFixed(1)}% in 5 minutes` };
    }

    const total5m = snap.buys5m + snap.sells5m;
    if (total5m >= 10 && snap.sells5m / total5m > RUG_SHIELD.sellShare) {
      return { trigger: "sell_pressure", liqBefore: maxLiq, detail: `${snap.sells5m}/${total5m} trades in the last 5 minutes were sells` };
    }

    const health = scorePool(snap);
    if (health.score < RUG_SHIELD.healthFloor) {
      return { trigger: "health_drop", liqBefore: maxLiq, detail: `Health Gate score fell to ${health.score}` };
    }
    return null;
  }

  private async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      await Promise.all([...this.watches.values()].map((w) => this.check(w)));
    } finally {
      this.busy = false;
    }
  }

  private async check(w: Watch) {
    let snap: PoolSnapshot;
    try {
      snap = await cg.pool(w.pool);
      w.failures = 0;
    } catch (e) {
      w.failures++;
      log.warn("failed to fetch pool", { pool: w.pool, failures: w.failures, err: String(e) });
      if (w.failures >= RUG_SHIELD.maxConsecutiveFetchFailures) {
        await this.fire(w, {
          pool: w.pool,
          mint: w.mint,
          trigger: "data_unavailable",
          liqBefore: w.history.at(-1)?.liq ?? 0,
          liqAfter: 0,
          priceUsd: w.lastPrice,
          detail: `pool data failed to load ${w.failures}× in a row`,
        });
      }
      return;
    }

    const now = Date.now();
    const hit = RugShield.evaluate(w, snap, now);
    w.history.push({ t: now, liq: snap.liquidityUsd });
    w.history = w.history.filter((h) => h.t >= now - 2 * RUG_SHIELD.liquidityWindowMs);
    w.lastPrice = snap.priceUsd;

    if (hit) {
      await this.fire(w, { pool: w.pool, mint: w.mint, trigger: hit.trigger, liqBefore: hit.liqBefore, liqAfter: snap.liquidityUsd, priceUsd: snap.priceUsd, detail: hit.detail });
    }
  }

  private async fire(w: Watch, e: TriggerEvent) {
    log.warn("TRIGGER", e);
    this.unwatch(w.pool); // cegah trigger ganda
    try {
      await this.onTrigger(e);
    } catch (err) {
      log.error("emergency exit failed, watching again", String(err));
      this.watches.set(w.pool, w);
    }
  }
}
