"use client";

import { useMemo, useRef, useState } from "react";
import type { ForecastCandle } from "@ekaria/shared";

const W = 900;
const H = 380;
const PAD = { t: 18, r: 78, b: 28, l: 8 };

type Handle = "h" | "c" | "l";

/** Re-chain a guess: each candle opens at the previous close; wicks always cover the body. */
export function normalizeGuess(g: ForecastCandle[], lastClose: number): ForecastCandle[] {
  let open = lastClose;
  return g.map((k) => {
    const n = { ...k, o: open };
    n.h = Math.max(n.h, n.o, n.c);
    n.l = Math.min(n.l, n.o, n.c);
    open = n.c;
    return n;
  });
}

const fmt = (p: number) => (p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toPrecision(4));

/**
 * Candle chart with draggable guess candles. History on the left, then the hidden slots.
 * When `reveal` is set, the actual candles, the player's guess and the agent's forecast are overlaid.
 */
export function CandleDraw({
  history,
  guess,
  onGuess,
  editable,
  reveal,
  partial,
}: {
  history: ForecastCandle[];
  guess: ForecastCandle[];
  onGuess?: (g: ForecastCandle[]) => void;
  editable: boolean;
  reveal?: { actual: ForecastCandle[]; agent: ForecastCandle[] } | null;
  /** Candles of the round that have formed so far (live rounds, before the reveal). */
  partial?: ForecastCandle[];
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ i: number; h: Handle } | null>(null);
  const lastClose = history.at(-1)?.c ?? 0;

  // Fixed price range while drawing (so the chart doesn't jump); widened at reveal to fit everything.
  const [lo, hi] = useMemo(() => {
    const hs = history.map((k) => k.h);
    const ls = history.map((k) => k.l);
    let min = Math.min(...ls);
    let max = Math.max(...hs);
    const span = Math.max(max - min, lastClose * 0.01);
    min -= span * 0.55;
    max += span * 0.55;
    if (reveal) {
      for (const k of [...reveal.actual, ...reveal.agent, ...guess]) {
        min = Math.min(min, k.l);
        max = Math.max(max, k.h);
      }
    }
    return [Math.max(0, min), max];
  }, [history, reveal, guess, lastClose]);

  // The three guess slots get a wider band than history candles, so they are easy to grab.
  const SLOT = 2.6;
  const slots = guess.length;
  const plotW = W - PAD.l - PAD.r;
  const plotH = H - PAD.t - PAD.b;
  const band = plotW / (history.length + slots * SLOT);
  const sband = band * SLOT;
  const histEnd = PAD.l + band * history.length;
  const x = (i: number) => (i < history.length ? PAD.l + band * (i + 0.5) : histEnd + sband * (i - history.length + 0.5));
  const y = (p: number) => PAD.t + ((hi - p) / (hi - lo)) * plotH;
  const toPrice = (py: number) => Math.min(hi, Math.max(lo, hi - ((py - PAD.t) / plotH) * (hi - lo)));

  const update = (i: number, h: Handle, price: number) => {
    const g = guess.map((k) => ({ ...k }));
    const k = g[i]!;
    if (h === "c") k.c = price;
    if (h === "h") k.h = Math.max(price, k.o, k.c);
    if (h === "l") k.l = Math.min(price, k.o, k.c);
    onGuess?.(normalizeGuess(g, lastClose));
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag || !svgRef.current) return;
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svgRef.current.getScreenCTM()!.inverse());
    update(drag.i, drag.h, toPrice(p.y));
  };

  const onKey = (i: number, h: Handle) => (e: React.KeyboardEvent) => {
    const step = (hi - lo) * (e.shiftKey ? 0.05 : 0.01);
    const k = guess[i]!;
    const cur = h === "c" ? k.c : h === "h" ? k.h : k.l;
    if (e.key === "ArrowUp") update(i, h, Math.min(hi, cur + step));
    else if (e.key === "ArrowDown") update(i, h, Math.max(lo, cur - step));
    else return;
    e.preventDefault();
  };

  const body = (k: ForecastCandle, cx: number, w: number, cls: string, key: string) => (
    <g key={key} className={`${cls} ${k.c >= k.o ? "up" : "down"}`}>
      <line x1={cx} x2={cx} y1={y(k.h)} y2={y(k.l)} />
      <rect x={cx - w / 2} width={w} y={y(Math.max(k.o, k.c))} height={Math.max(1.5, Math.abs(y(k.o) - y(k.c)))} rx={1.5} />
    </g>
  );

  const divider = histEnd;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => lo + (hi - lo) * f);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className={`candle-draw${drag ? " dragging" : ""}`}
      onPointerMove={onMove}
      onPointerUp={() => setDrag(null)}
      onPointerLeave={() => setDrag(null)}
      role="img"
      aria-label="Price chart: recent 5-minute candles followed by the three candles to predict"
    >
      {ticks.map((p) => (
        <g key={p} className="grid">
          <line x1={PAD.l} x2={W - PAD.r} y1={y(p)} y2={y(p)} />
          <text x={W - PAD.r + 8} y={y(p) + 4}>{fmt(p)}</text>
        </g>
      ))}
      <rect className="slot-zone" x={divider} y={PAD.t} width={sband * slots} height={plotH} />
      <line className="divider" x1={divider} x2={divider} y1={PAD.t - 8} y2={H - PAD.b + 6} />
      <text className="zone-label" x={divider + 8} y={H - PAD.b + 18}>
        {reveal ? "the reveal" : "your call"}
      </text>

      {history.map((k, i) => body(k, x(i), band * 0.6, "hist", `h${k.t}`))}
      {partial?.map((k, i) => body(k, x(history.length + i), sband * 0.42, "actual", `p${k.t}`))}

      {reveal && (
        <>
          {reveal.actual.map((k, i) => body(k, x(history.length + i), sband * 0.3, "actual", `a${k.t}`))}
          {reveal.agent.map((k, i) => body(k, x(history.length + i) + sband * 0.3, sband * 0.16, "agent", `g${k.t}`))}
          {guess.map((k, i) => body(k, x(history.length + i) - sband * 0.3, sband * 0.16, "you", `y${k.t}`))}
        </>
      )}

      {!reveal &&
        guess.map((k, i) => {
          const cx = x(history.length + i);
          return (
            <g key={`g${k.t}`}>
              {body(k, cx, sband * 0.34, "you", `yb${k.t}`)}
              {editable &&
                (["h", "c", "l"] as Handle[]).map((h) => {
                  const py = y(h === "c" ? k.c : h === "h" ? k.h : k.l);
                  return (
                    <g
                      key={h}
                      className={`handle handle-${h}`}
                      tabIndex={0}
                      role="slider"
                      aria-label={`Candle ${i + 1} ${h === "c" ? "close" : h === "h" ? "high" : "low"}`}
                      aria-valuenow={Number((h === "c" ? k.c : h === "h" ? k.h : k.l).toPrecision(6))}
                      onPointerDown={(e) => {
                        (e.target as Element).setPointerCapture?.(e.pointerId);
                        setDrag({ i, h });
                      }}
                      onKeyDown={onKey(i, h)}
                    >
                      <circle cx={cx} cy={py} r={16} className="hit" />
                      {h === "c" ? <rect x={cx - 9} y={py - 5} width={18} height={10} rx={3} /> : <circle cx={cx} cy={py} r={6} />}
                    </g>
                  );
                })}
            </g>
          );
        })}
    </svg>
  );
}
