"use client";

import "./demo.css";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { similarity, type ForecastCandle } from "@ekaria/shared";
import { Barcode } from "@/components/Receipt";

/**
 * A self-playing round of Beat the AI for the landing page: the agent seals a call, a player draws theirs,
 * the real candles arrive, both get scored. It loops. The real game lives on the receipts page.
 */

type K = [o: number, h: number, l: number, c: number];
const closes = [50, 47, 49, 45, 42, 44, 48, 46, 51, 54, 52, 56, 55, 58, 57, 60];
const HIST: K[] = closes.map((c, i) => {
  const o = i ? closes[i - 1]! : 52;
  return [o, Math.max(o, c) + 2 + (i % 3), Math.min(o, c) - 2 - (i % 2), c];
});
const AGENT: K[] = [[60, 63, 58, 62], [62, 66, 61, 65], [65, 67, 61, 63]];
const YOU: K[] = [[60, 61, 55, 56], [56, 59, 53, 58], [58, 60, 54, 55]];
const REAL: K[] = [[60, 64, 59, 63], [63, 68, 62, 66], [66, 67, 60, 61]];
const asCandles = (ks: K[]): ForecastCandle[] => ks.map(([o, h, l, c], i) => ({ t: i, o, h, l, c }));
const SCORE = { you: similarity(asCandles(YOU), asCandles(REAL)), agent: similarity(asCandles(AGENT), asCandles(REAL)) };

const DEMO_HASH = "df3ae81c07b94e2a5d6f18c3b70e942da15c6e8f0b2d47a9e3c51f6d8a290c37b";
const fmt = (k: K) => `${k[3] >= k[0] ? "▲" : "▼"} ${k[3].toFixed(2)}`;

const y = (p: number) => 290 - (p - 34) * 6.2;
const HX = (i: number) => 24 + i * 25;
const SX = (i: number) => 440 + i * 56;

/** [how long the phase lasts in ms, which caption it belongs to] */
const PHASES: [number, number][] = [
  [1300, 0], // history settles
  [1700, 0], // agent draws its call
  [1800, 0], // sealed on Solana
  [2600, 1], // you draw
  [2900, 2], // real candles form
  [4200, 3], // reveal + score
];
const CAPTIONS = [
  ["the agent calls it", "It predicts the next three 5-minute candles and seals the call on Solana. From now on it can't change it."],
  ["you call it", "You drag three candles to where you think the price goes."],
  ["the market answers", "Fifteen minutes later the real candles are in."],
  ["closest wins", "Both calls are scored 0–100 against what really happened. The agent's call was on Solana the whole time."],
];

function Candle({ k, x, w, cls, style }: { k: K; x: number; w: number; cls: string; style?: React.CSSProperties }) {
  const [o, h, l, c] = k;
  const up = c >= o;
  return (
    <g className={`${cls} ${up ? "up" : "down"}`} style={style}>
      <line x1={x + w / 2} x2={x + w / 2} y1={y(h)} y2={y(l)} />
      <rect x={x} width={w} y={y(Math.max(o, c))} height={Math.max(3, Math.abs(y(o) - y(c)))} rx={2} />
    </g>
  );
}

export function PredictionDemo() {
  const [phase, setPhase] = useState(-1);
  const [loop, setLoop] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase(PHASES.length - 1);
      return;
    }
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setPhase((p) => (p < 0 ? 0 : p)), {
      threshold: 0.35,
    });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (phase < 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => {
      if (phase === PHASES.length - 1) {
        setLoop((n) => n + 1);
        setPhase(0);
      } else setPhase(phase + 1);
    }, PHASES[phase]![0]);
    return () => clearTimeout(t);
  }, [phase]);

  const cap = phase < 0 ? 0 : PHASES[phase]![1];
  const at = (p: number) => phase >= p;
  const winner = SCORE.you > SCORE.agent ? "you win" : SCORE.agent > SCORE.you ? "the agent wins" : "dead even";

  return (
    <div className="demo" ref={ref}>
      <ol className="demo-steps">
        {CAPTIONS.map(([h, p], i) => (
          <li key={h} className={i === cap ? "on" : i < cap ? "done" : ""}>
            <span>{i + 1}</span>
            <div>
              <b>{h}</b>
              <p>{p}</p>
            </div>
          </li>
        ))}
        <li className="demo-cta">
          <Link href="/verifier#play" className="btn btn-lime">
            now you try <span aria-hidden="true">→</span>
          </Link>
          <small>a live round against the real agent, in receipts</small>
        </li>
      </ol>

      <div className="demo-board" aria-label="Animated example of one round" role="img">
        <div className="demo-top">
          <span>
            <b>DEMO / SOL</b> · 5-minute candles
          </span>
          <span className={`demo-pill p${phase}`}>
            {phase <= 1 ? "agent thinking…" : phase === 2 ? "🔒 sealed on solana" : phase === 3 ? "your turn" : phase === 4 ? "candles forming…" : winner}
          </span>
        </div>
        <div className="demo-stage">
        <svg viewBox="0 0 640 300" key={loop}>
          {[40, 50, 60].map((p) => (
            <line key={p} className="demo-grid" x1={0} x2={640} y1={y(p)} y2={y(p)} />
          ))}
          {HIST.map((k, i) => (
            <Candle key={i} k={k} x={HX(i)} w={14} cls="d-hist" style={{ animationDelay: `${i * 55}ms` }} />
          ))}
          <line className="demo-now" x1={425} x2={425} y1={10} y2={292} />
          <rect className={`demo-zone ${at(0) ? "on" : ""}`} x={428} y={10} width={200} height={282} rx={8} />

          {/* agent: drawn, then sealed (hidden) until the reveal */}
          <g className={`d-agent-wrap ${at(1) ? "on" : ""} ${at(2) && !at(5) ? "sealed" : ""}`}>
            {AGENT.map((k, i) => (
              <Candle key={i} k={k} x={SX(i) + 2} w={24} cls="d-agent" style={{ animationDelay: `${i * 260}ms` }} />
            ))}
          </g>
          {at(2) && !at(5) && (
            <g className="d-seal">
              <rect x={436} y={y(70)} width={188} height={34} rx={8} />
              <text x={530} y={y(70) + 22} textAnchor="middle">
                AGENT&apos;S CALL · SEALED
              </text>
            </g>
          )}

          {/* you */}
          {at(3) &&
            YOU.map((k, i) => (
              <Candle key={i} k={k} x={SX(i) + 2} w={24} cls="d-you" style={{ animationDelay: `${300 + i * 650}ms` }} />
            ))}
          {phase === 3 && <circle className="d-cursor" r={7} />}

          {/* real */}
          {at(4) &&
            REAL.map((k, i) => (
              <Candle key={i} k={k} x={SX(i) + 2} w={24} cls="d-real" style={{ animationDelay: `${i * 850}ms` }} />
            ))}
        </svg>

          <div className="printer" aria-hidden="true">
            <div className="printer-slot">
              <span className={at(2) ? "on" : ""} />
              {at(2) ? "printed to solana" : "waiting for the agent…"}
            </div>
            <div className="printer-window">
              <article className={`receipt demo-r ${at(2) ? "printed" : ""}`}>
                <p className="receipt-title">AGENT&apos;S CALL ✦ #0201</p>
                <p className="receipt-muted">DEMO / SOL</p>
                <hr />
                <dl className="receipt-lines">
                  {AGENT.map((k, i) => (
                    <div key={i}>
                      <dt>CANDLE {i + 1}</dt>
                      <dd>{at(5) ? fmt(k) : <span className="d-redact" />}</dd>
                    </div>
                  ))}
                  <div>
                    <dt>READ</dt>
                    <dd>{at(5) ? "trend" : <span className="d-redact short" />}</dd>
                  </div>
                </dl>
                {at(2) && !at(5) && <p className="d-stamp">🔒 sealed</p>}
                <hr />
                <dl className="receipt-lines">
                  <div>
                    <dt>SEALED AT</dt>
                    <dd>01:19:06</dd>
                  </div>
                  <div>
                    <dt>CANDLE 1 AT</dt>
                    <dd>01:25:00</dd>
                  </div>
                  <div>
                    <dt>HASH</dt>
                    <dd>df3ae8…0c37b</dd>
                  </div>
                </dl>
                {at(5) && <p className="d-check">✓ on Solana 5m 54s before candle 1. It couldn&apos;t have seen the answer.</p>}
                <Barcode hash={DEMO_HASH} />
              </article>
            </div>
          </div>
        </div>

        <div className="demo-foot">
          <p className="demo-note">
            {phase <= 1
              ? "The agent reads the chart and makes its call…"
              : phase === 2
                ? "…and prints it to Solana as a receipt. The candles are hidden, but the call can't change."
                : phase === 3
                  ? "You draw yours. You could even peek at the receipt: it's public."
                  : phase === 4
                    ? "The real candles arrive."
                    : "Receipt opened. Same call it sealed before the candles existed."}
          </p>
          <div className={`demo-score ${at(5) ? "on" : ""}`}>
            <div>
              <b>{at(5) ? SCORE.you : "–"}</b>
              <span>you</span>
            </div>
            <div>
              <b>{at(5) ? SCORE.agent : "–"}</b>
              <span>agent</span>
            </div>
          </div>
        </div>
        <div className="demo-legend" aria-hidden="true">
          <span className="lg-you">you</span>
          <span className="lg-agent">agent</span>
          <span className="lg-actual">what really happened</span>
        </div>
      </div>
    </div>
  );
}
