"use client";

import { useEffect, useState } from "react";
import { Receipt } from "@/components/Receipt";
import { short } from "@/lib/api";
import type { DecisionRow } from "@/lib/types";

/** Deterministic candles: a drift up into a tight range, then the agent's 3-candle guess. */
const SERIES = (() => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let p = 50;
  return Array.from({ length: 19 }, (_, i) => {
    const o = p;
    const drift = i < 9 ? 1.4 : i < 16 ? (i % 2 ? -1 : 1) * 0.6 : 1.1;
    const c = o + drift + (rnd() - 0.5) * (i < 16 ? 5 : 2);
    const h = Math.max(o, c) + rnd() * 2.6;
    const l = Math.min(o, c) - rnd() * 2.6;
    p = c;
    return { o, c, h, l, guess: i >= 16 };
  });
})();
const LO = Math.min(...SERIES.map((k) => k.l)) - 2;
const HI = Math.max(...SERIES.map((k) => k.h)) + 2;
const W = 320;
const H = 110;
const y = (v: number) => H - ((v - LO) / (HI - LO)) * H;
const STEP = W / (SERIES.length + 2);
const GUESS_X = 16 * STEP + STEP * 0.25;
const LOOP_MS = 13_000;

/** Hero motion: candles draw in, the agent's call is scanned and sealed, then the real receipt prints. */
export function HeroPrint({ row }: { row: DecisionRow | null }) {
  const [cycle, setCycle] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setCycle((c) => c + 1), LOOP_MS);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="hp" key={cycle} aria-label="The agent reads the chart, seals its decision, and prints the receipt">
      <div className="hp-screen">
        <div className="hp-head">
          <span>{row ? short(row.decision.token, 3) : "token"} · 5m</span>
          <span className="hp-state">
            <i className="hp-s1">guessing next 3…</i>
            <i className="hp-s2">sealing on Solana</i>
            <i className="hp-s3">sealed ✓</i>
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="hp-chart" preserveAspectRatio="none">
          <rect className="hp-zone" x={GUESS_X} y="0" width={W - GUESS_X} height={H} />
          <text className="hp-zone-label" x={GUESS_X + 5} y="12">
            ai guess
          </text>
          {SERIES.map((k, i) => {
            const x = i * STEP + STEP / 2 + (k.guess ? STEP * 0.9 + (i - 16) * STEP * 0.3 : 0);
            const up = k.c >= k.o;
            const delay = k.guess ? 1.1 + (i - 16) * 0.35 : 0.05 + i * 0.045;
            return (
              <g key={i} className={`${up ? "up" : "dn"} ${k.guess ? "guess" : ""}`} style={{ animationDelay: `${delay}s` }}>
                <line x1={x} x2={x} y1={y(k.h)} y2={y(k.l)} />
                <rect x={x - STEP * 0.3} width={STEP * 0.6} y={y(Math.max(k.o, k.c))} height={Math.max(1.5, Math.abs(y(k.o) - y(k.c)))} rx="1" />
              </g>
            );
          })}
          <rect className="hp-scan" x="0" y="0" width="3" height={H} />
        </svg>
        <div className="hp-slot" aria-hidden="true" />
      </div>
      <div className="hp-paper">
        <Receipt row={row} />
      </div>
    </div>
  );
}
