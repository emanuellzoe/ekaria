"use client";

import Link from "next/link";
import { COINGECKO_API_URL, Logo, SOLANA_URL } from "@/components/Brand";
import { PredictionDemo } from "@/components/PredictionDemo";
import LightRays from "@/components/rb/LightRays";
import "./landing-idea.css";
import { short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { DecisionRow, RescueEvent, Status } from "@/lib/types";

const TRIGGER: Record<string, string> = {
  liquidity_drop: "Pool draining",
  health_drop: "Health crashed",
  sell_pressure: "Sell pressure",
  data_unavailable: "Data went dark",
  kill_switch: "Kill switch",
};
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** A strip of squares that dissolves the hero into the page, like a pixel transition frozen mid-way. */
function PixelEdge() {
  const cols = 48;
  const rows = 6;
  const cells: { x: number; y: number; o: number }[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const r = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1; // fixed noise
      if (r < (y + 1) / (rows + 1)) cells.push({ x, y, o: 0.35 + r * 0.65 });
    }
  return (
    <svg className="pixel-edge" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true">
      {cells.map((c) => (
        <rect key={`${c.x}-${c.y}`} x={c.x} y={c.y} width={1.02} height={1.02} opacity={c.o} />
      ))}
      <rect x={0} y={rows - 0.02} width={cols} height={1} />
    </svg>
  );
}

const SCENES = [
  {
    n: 1,
    label: "Pick",
    title: "Skip the scams",
    href: "/tokens",
    img: "/scenes/pick.jpg",
  },
  {
    n: 2,
    label: "Trade",
    title: "Receipt first, trade second",
    href: "/dashboard",
    img: "/scenes/trade.jpg",
  },
  {
    n: 3,
    label: "Protect",
    title: "Out before the rug",
    href: "/feed",
    img: "/scenes/protect.jpg",
  },
] as const;

export default function Landing() {
  const { data: status } = usePoll<Status>("/status", 30_000);
  const { data: stats } = usePoll<{ tokensScored: number; rescues: number }>("/stats", 30_000);
  const { data: rows } = usePoll<DecisionRow[]>("/decisions?limit=5", 30_000);
  const { data: rescues } = usePoll<RescueEvent[]>("/rescues", 60_000);

  const latest = rows?.slice(0, 2) ?? [];
  const rug = rescues?.[0];

  return (
    <main className="landing">
      {/* ------------------------------------------------ hero: full-bleed scene + live activity */}
      <section className="scene-hero">
        <div className="scene-bg" aria-hidden="true">
          <LightRays raysOrigin="top-center" raysColor="#c8ff3d" raysSpeed={0.8} lightSpread={0.9} rayLength={1.4} followMouse mouseInfluence={0.08} noiseAmount={0.06} distortion={0.04} />
        </div>
        <div className="scene-inner">
          <div className="scene-copy">
            <h1>
              Ekaria trades small
              <br />
              Solana tokens with AI
            </h1>
            <p>And writes every move to Solana before it makes it.</p>
            <div className="scene-ctas">
              <Link href="/verifier#play" className="glass-btn solid">
                Beat the AI <span aria-hidden="true">›</span>
              </Link>
              <Link href="/verifier" className="glass-btn">
                Check the receipts
              </Link>
            </div>
          </div>

          <ul className="toasts" aria-label="What the agent did lately">
            {latest.map((r, i) => (
              <li key={r.seq} style={{ animationDelay: `${0.4 + i * 0.35}s` }}>
                <span className="toast-ic">✓</span>
                <div>
                  <b>Receipt #{r.seq} sealed</b>
                  <small>
                    {r.decision.mode} · health {r.decision.inputs?.health?.score ?? "–"}/100 · {short(r.decision.token, 4)}
                  </small>
                </div>
                <time>{hhmm(r.decision.timestamp)}</time>
              </li>
            ))}
            {rug && (
              <li style={{ animationDelay: "1.1s" }}>
                <span className="toast-ic bad">!</span>
                <div>
                  <b>Rug exit</b>
                  <small>{TRIGGER[rug.trigger] ?? "Danger"}. Sold to USDC.</small>
                </div>
                <time>{hhmm(rug.timestamp)}</time>
              </li>
            )}
            {!latest.length && (
              <li>
                <span className="toast-ic">…</span>
                <div>
                  <b>Reading the ledger</b>
                  <small>Fetching the latest receipts</small>
                </div>
              </li>
            )}
          </ul>

          <a href="#product" className="scene-pill">
            <span className="dot-live" aria-hidden="true" /> {status?.commits ?? "…"} receipts on Solana <span aria-hidden="true">↓</span>
          </a>
        </div>
        <PixelEdge />
      </section>

      {/* ------------------------------------------------ product */}
      <section className="intro" id="product">
        <h2>
          Ekaria picks safe tokens, trades them,
          <br />
          <span className="dim">and proves every single move.</span>
        </h2>
        <p>Before each trade it seals its call on Solana. Then anyone can check it, try to fake it, or try to beat it.</p>
      </section>

      <section className="window-wrap" id="play">
        <div className="window">
          <div className="window-bar">
            <i />
            <i />
            <i />
            <span>Beat the AI</span>
          </div>
          <div className="window-body">
            <PredictionDemo />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ three scenes */}
      <section className="scenes" id="how" aria-label="How it works">
        {SCENES.map((s) => (
          <Link key={s.n} href={s.href} className={`scene-card sc-${s.n}`} style={{ "--img": `url(${s.img})` } as React.CSSProperties}>
            <span className="scene-tag">
              <em>{s.n}</em> {s.label}
            </span>
            <h3>{s.title}</h3>
            <div className="scene-ui">
              {s.n === 1 && (
                <>
                  <p className="ui-k">Health check</p>
                  <p className="ui-big">{stats?.tokensScored?.toLocaleString("en-US") ?? "…"}</p>
                  <p className="ui-sub">tokens scored · under 75 = skipped</p>
                  <div className="ui-bars" aria-hidden="true">
                    {[92, 81, 77, 64, 41, 23].map((v) => (
                      <span key={v} className={v >= 75 ? "ok" : ""} style={{ height: `${v}%` }} />
                    ))}
                  </div>
                </>
              )}
              {s.n === 2 && (
                <>
                  <p className="ui-k">Latest receipt</p>
                  {rows?.slice(0, 3).map((r) => (
                    <p key={r.seq} className="ui-row">
                      <span>#{r.seq}</span>
                      <span>{r.decision.mode}</span>
                      <span className="ok">sealed ✓</span>
                    </p>
                  ))}
                </>
              )}
              {s.n === 3 && (
                <>
                  <p className="ui-k">Rug Shield</p>
                  <p className="ui-big">{stats?.rescues ?? "…"}</p>
                  <p className="ui-sub">exit{stats?.rescues === 1 ? "" : "s"} to USDC, each one logged</p>
                  <p className="ui-row">
                    <span>liquidity</span>
                    <span className="bad">−30% / 5 min</span>
                  </p>
                </>
              )}
            </div>
          </Link>
        ))}
      </section>

      {/* ------------------------------------------------ check */}
      <section className="intro">
        <h2>
          Don&apos;t trust it.
          <br />
          <span className="dim">Check it in your browser.</span>
        </h2>
      </section>
      <div className="checks">
        <Link href="/verifier" className="check">
          <b>Re-check every receipt</b>
          <span>Your browser vs. Solana</span>
        </Link>
        <Link href="/verifier#tamper" className="check">
          <b>Try to fake one</b>
          <span>Watch the hash break</span>
        </Link>
        <Link href="/verifier#play" className="check">
          <b>Beat its calls</b>
          <span>Draw 3 candles, closest wins</span>
        </Link>
      </div>

      <div className="built-on" aria-label="Built with">
        <a href={SOLANA_URL} target="_blank" rel="noreferrer">
          <Logo name="solana-logo" height={18} />
        </a>
        <a href={COINGECKO_API_URL} target="_blank" rel="noreferrer">
          <Logo name="coingecko-api" height={24} />
        </a>
      </div>

      {/* ------------------------------------------------ closer */}
      <section className="scene-closer">
        <div className="scene-bg" aria-hidden="true">
          <LightRays raysOrigin="bottom-center" raysColor="#c8ff3d" raysSpeed={0.6} lightSpread={1.2} rayLength={1.1} noiseAmount={0.05} />
        </div>
        <div className="scene-closer-copy">
          <h2>Stop trusting. Start checking.</h2>
          <div className="scene-ctas">
            <Link href="/verifier#play" className="glass-btn solid">
              Beat the AI <span aria-hidden="true">›</span>
            </Link>
            <Link href="/verifier" className="glass-btn">
              Verify it yourself
            </Link>
          </div>
          <p className="fine">Paper money, real prices · Solana devnet · open source</p>
        </div>
      </section>
    </main>
  );
}
