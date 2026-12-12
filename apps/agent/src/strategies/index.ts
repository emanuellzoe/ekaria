import type { GridParams, RegimeSignals, TrendParams } from "@ekaria/shared";
import { trendScore } from "../regime-brain/classify.js";

export interface Position {
  mint: string;
  pool: string;
  qty: number; // jumlah token
  entryPrice: number;
  peakPrice: number;
  costUsd: number;
  openedAt: number;
  /** Strategi yang membuka posisi; posisi dikelola strategi ini sampai ditutup. */
  mode: "trend" | "grid";
  /** Parameter saat posisi dibuka (tidak ikut berubah kalau regime berganti). */
  params: TrendParams | GridParams;
  gridFilled?: number[]; // indeks level grid yang terisi
}

export interface OrderIntent {
  side: "buy" | "sell";
  mint: string;
  pool: string;
  sizeUsd: number; // untuk buy
  qty?: number; // untuk sell (jumlah token)
  reason: string;
  strategy: "trend" | "grid" | "exit";
  gridLevel?: number;
  /** Parameter strategi untuk disimpan di posisi baru. */
  params?: TrendParams | GridParams;
}

/** Trend mode: masuk saat skor sinyal ≥ ambang; keluar via TP / SL / trailing. */
export function trendOrders(
  mint: string,
  pool: string,
  price: number,
  signals: RegimeSignals | null,
  p: TrendParams,
  budgetUsd: number,
  pos: Position | undefined,
): OrderIntent[] {
  if (!pos) {
    if (!signals) return [];
    const s = trendScore(signals);
    return s >= p.entryThreshold
      ? [{ side: "buy", mint, pool, sizeUsd: budgetUsd, reason: `trend entry, signal score ${s.toFixed(2)}`, strategy: "trend", params: p }]
      : [];
  }
  const sell = (reason: string): OrderIntent[] => [{ side: "sell", mint, pool, sizeUsd: 0, qty: pos.qty, reason, strategy: "trend" }];
  const ch = ((price - pos.entryPrice) / pos.entryPrice) * 100;
  const fromPeak = ((pos.peakPrice - price) / pos.peakPrice) * 100;
  if (ch >= p.takeProfitPct) return sell(`take-profit ${ch.toFixed(1)}%`);
  if (ch <= -p.stopLossPct) return sell(`stop-loss ${ch.toFixed(1)}%`);
  if (ch > 0 && fromPeak >= p.trailingStopPct) return sell(`trailing stop ${fromPeak.toFixed(1)}% below peak`);
  return [];
}

export function gridLevels(g: GridParams): number[] {
  const step = (g.upper - g.lower) / g.levels;
  return Array.from({ length: g.levels + 1 }, (_, i) => g.lower + step * i);
}

/**
 * Grid mode (sederhana, cocok untuk siklus 5 menit):
 * beli 1 slot saat harga turun ke level di bawah tengah yang belum terisi,
 * jual slot itu saat harga naik ≥ satu level di atasnya.
 */
export function gridOrders(
  mint: string,
  pool: string,
  price: number,
  g: GridParams,
  budgetUsd: number,
  pos: Position | undefined,
): OrderIntent[] {
  const levels = gridLevels(g);
  const slotUsd = budgetUsd / Math.ceil(g.levels / 2);
  const filled = new Set(pos?.gridFilled ?? []);
  const mid = Math.floor(levels.length / 2);

  for (const i of filled) {
    if (price >= levels[i + 1]!) {
      const qty = pos ? pos.qty / Math.max(filled.size, 1) : 0;
      return [{ side: "sell", mint, pool, sizeUsd: 0, qty, reason: `grid sell level ${i}→${i + 1}`, strategy: "grid", gridLevel: i }];
    }
  }
  for (let i = mid - 1; i >= 0; i--) {
    if (!filled.has(i) && price <= levels[i]!) {
      return [{ side: "buy", mint, pool, sizeUsd: slotUsd, reason: `grid buy level ${i}`, strategy: "grid", gridLevel: i, params: g }];
    }
  }
  if (price < g.lower * 0.97 && pos) {
    return [{ side: "sell", mint, pool, sizeUsd: 0, qty: pos.qty, reason: "price broke below the grid band, closing grid", strategy: "grid" }];
  }
  return [];
}
