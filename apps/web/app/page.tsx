"use client";

import Link from "next/link";
import { COINGECKO_API_URL, Logo, SOLANA_URL } from "@/components/Brand";
import { Receipt } from "@/components/Receipt";
import "./landing-idea.css";
import { short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { DecisionRow, Status } from "@/lib/types";

const steps = [
  {
    n: "01",
    title: "vibe check",
    tag: "Health Gate",
    logo: "coingecko-mark" as const,
    body: "Every cycle it scores Solana pools with CoinGecko data: liquidity, volume, pool age, volatility and buy/sell flow. Weak score? It won't touch it.",
  },
  {
    n: "02",
    title: "read the room",
    tag: "Regime Brain",
    logo: null,
    body: "A local LLM picks trend, grid or halt from real indicators (EMA, MACD, RSI, Bollinger). It has to cite a number, or the math overrules it.",
  },
  {
    n: "03",
    title: "receipts first",
    tag: "Proof Layer",
    logo: "solana-mark" as const,
    body: "The full decision is hashed and committed to Solana before any order goes out. Each receipt chains to the last, so a bad call can't quietly disappear.",
  },
  {
    n: "04",
    title: "rug radar",
    tag: "Rug Shield",
    logo: null,
    body: "It watches every pool it holds. Liquidity pulled or sellers taking over? It bails to USDC first and logs the exit on-chain right after.",
  },
];

const finePrint = [
  ["paper money, real data.", "It trades on Solana devnet with live CoinGecko prices and simulated fills. No real funds are at risk."],
  ["not rug-proof.", "A rug that pulls all liquidity in one transaction can't be front-run. Rug Shield is built for slow rugs and dumps."],
  ["small brain, hard rules.", "The LLM is a small local model. When it says something off, hard-coded risk limits win every time."],
  ["nothing hidden.", "Open source. Every decision is public, including the bad ones."],
];

export default function Landing() {
  const { data: status } = usePoll<Status>("/status", 30_000);
  const { data: stats } = usePoll<{ tokensScored: number; rescues: number }>("/stats", 30_000);
  const { data: rows } = usePoll<DecisionRow[]>("/decisions?limit=5", 30_000);

  const latest = rows?.[0] ?? null;
  const chain = rows ? [...rows].slice(0, 4).reverse() : [];
  const live = status && !status.snapshotAt && status.running;

  const ticker = [
    `${stats?.tokensScored?.toLocaleString("en-US") ?? "…"} tokens vibe-checked`,
    `${status?.commits ?? "…"} receipts on solana`,
    `${status?.attests ?? "…"} outcomes attested`,
    `${stats?.rescues ?? "…"} rug exits`,
    `~0.000005 SOL per receipt`,
    `0 trust required`,
  ];

  return (
    <main className="landing">
      {/* ------------------------------------------------ hero */}
      <section className="hero">
        <div className="hero-copy">
          <p className="sticker">
            <span className={live ? "pulse" : "pulse pulse-off"} aria-hidden="true" />
            <Logo name="solana-mark" height={12} decorative />
            {live ? "live" : "recorded"} on solana devnet · paper trading
          </p>
          <h1 className="hero-title">
            the ai trader
            <br />
            that keeps its <mark>receipts</mark>.
          </h1>
          <p className="hero-sub">
            Every AI agent says &ldquo;trust me&rdquo;. Ekaria posts a receipt to Solana before every move: what it saw,
            what it thought and what it&apos;s about to do. Trading long-tail Solana tokens is the stress test.{" "}
            <em>No vibes. Just receipts.</em>
          </p>
          <div className="hero-ctas">
            <Link href="/verifier" className="btn btn-lime">
              check the receipts <span aria-hidden="true">→</span>
            </Link>
            <Link href="/verifier#tamper-title" className="btn btn-ghost">
              try to cheat it
            </Link>
            <Link href="/play" className="btn btn-ghost">
              beat the ai
            </Link>
          </div>
        </div>
        <div className="hero-receipt">
          <span className="receipt-label" aria-hidden="true">
            latest decision, for real ↓
          </span>
          <Receipt row={latest} />
        </div>
      </section>

      {/* ------------------------------------------------ built on */}
      <div className="built-on" aria-label="Built with">
        <a href={SOLANA_URL} target="_blank" rel="noreferrer" className="built-on-item">
          <span className="built-on-label">receipts committed on</span>
          <Logo name="solana-logo" height={20} />
        </a>
        <a href={COINGECKO_API_URL} target="_blank" rel="noreferrer" className="built-on-item">
          <span className="built-on-label">market data powered by</span>
          <Logo name="coingecko-api" height={26} />
        </a>
      </div>

      {/* ------------------------------------------------ ticker */}
      <div className="ticker" aria-label="Agent stats">
        <div className="ticker-track">
          {[0, 1].map((k) => (
            <span key={k} aria-hidden={k === 1}>
              {ticker.map((t) => (
                <span key={t} className="ticker-item">
                  {t} <b aria-hidden="true">✦</b>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* ------------------------------------------------ how it thinks */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">how it works</p>
          <h2 className="section-title">
            four steps, <i>zero</i> blind trust.
          </h2>
        </div>
        <ol className="steps">
          {steps.map((s) => (
            <li key={s.n} className="step">
              <span className="step-n">{s.n}</span>
              <h3>{s.title}</h3>
              <span className="step-tag">
                {s.logo && <Logo name={s.logo} height={12} decorative />}
                {s.tag}
              </span>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ hash chain */}
      <section className="section chain-section">
        <div className="section-head">
          <p className="kicker">the proof</p>
          <h2 className="section-title">
            don&apos;t trust. <i>verify.</i>
          </h2>
          <p className="section-sub">
            Every receipt is folded into one running hash stored on Solana. Edit, delete or reorder a single old decision and
            every hash after it breaks. The Verifier redoes the math in your browser. No login, no &ldquo;trust me bro&rdquo;.
          </p>
        </div>
        <div className="chain" aria-label="Latest decisions in the hash chain">
          {chain.length === 0 && <p className="receipt-muted">loading the chain…</p>}
          {chain.map((r, i) => (
            <div key={r.seq} className="chain-link">
              <div className={i === chain.length - 1 ? "block block-head" : "block"}>
                <span className="block-seq">#{r.seq}</span>
                <span className="block-hash">{short(r.hash, 6)}</span>
                <span className="block-mode">{r.decision.mode}</span>
                {i === chain.length - 1 && <span className="block-tag">head</span>}
              </div>
              {i < chain.length - 1 && <span className="chain-arrow" aria-hidden="true">→</span>}
            </div>
          ))}
        </div>
        <div className="hero-ctas">
          <Link href="/verifier" className="btn btn-lime">
            run the verifier <span aria-hidden="true">→</span>
          </Link>
          <Link href="/verifier#tamper-title" className="btn btn-ghost">
            or try to cheat it
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------ game */}
      <section className="section game-teaser">
        <div className="section-head">
          <p className="kicker">the game</p>
          <h2 className="section-title">
            think you read charts better? <i>beat the ai.</i>
          </h2>
          <p className="section-sub">
            Every cycle the agent calls the next three 5-minute candles from the same brain it trades with, and seals the call
            on Solana before they form. Draw yours. When the candles close, the one closer to reality wins. It can&apos;t
            change its call after the fact, and you can check that on Solana.
          </p>
        </div>
        <svg className="teaser-candles" viewBox="0 0 360 120" aria-hidden="true">
          {[[20, 70, 52, 80, 60], [60, 60, 40, 72, 46], [100, 48, 30, 58, 36], [140, 40, 34, 66, 58], [180, 56, 44, 70, 50]].map(([x, o, h, l, c]) => (
            <g key={x} className={c! < o! ? "t-up" : "t-down"}>
              <line x1={x! + 8} x2={x! + 8} y1={h} y2={l} />
              <rect x={x} width={16} y={Math.min(o!, c!)} height={Math.max(2, Math.abs(o! - c!))} rx={2} />
            </g>
          ))}
          <line className="t-div" x1={214} x2={214} y1={6} y2={114} />
          {[[230, 50, 34], [270, 34, 22], [310, 22, 30]].map(([x, o, c]) => (
            <g key={x} className="t-you">
              <line x1={x! + 10} x2={x! + 10} y1={Math.min(o!, c!) - 10} y2={Math.max(o!, c!) + 10} />
              <rect x={x} width={20} y={Math.min(o!, c!)} height={Math.max(2, Math.abs(o! - c!))} rx={2} />
              <circle cx={x! + 10} cy={c} r={4} />
            </g>
          ))}
          <text x={226} y={112}>your call ?</text>
        </svg>
        <div className="hero-ctas">
          <Link href="/play" className="btn btn-lime">
            play beat the agent <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------ bigger idea */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">the bigger idea</p>
          <h2 className="section-title">
            receipts for <i>any</i> ai agent.
          </h2>
          <p className="section-sub">
            AI agents are starting to move real money, and right now you just have to believe them. Ekaria isn&apos;t really
            about one trading bot. It&apos;s proof that an agent can be audited by anyone, cheaply, without trusting the
            people who run it. Trading is the hardest place to prove that, so that&apos;s where we started.
          </p>
        </div>
        <ol className="idea-steps">
          <li>
            <span>open a ledger</span>
            <code>init_agent()</code>
            <p>Any wallet opens its own ledger account on Solana. No permission, no allowlist.</p>
          </li>
          <li>
            <span>commit before acting</span>
            <code>commit_decision(seq, sha256(decision))</code>
            <p>Hash the full decision and post it before doing anything. About 0.000005 SOL per receipt.</p>
          </li>
          <li>
            <span>prove what happened</span>
            <code>attest_outcome(seq, result)</code>
            <p>Record the result after. Anyone can recompute the whole chain in a browser.</p>
          </li>
        </ol>
        <p className="idea-note">
          Honest status: the program is open for any wallet, but its extra fields (mode, token) are still trading-shaped. The
          decision hash itself can cover any JSON.
        </p>
      </section>

      {/* ------------------------------------------------ fine print */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">fine print</p>
          <h2 className="section-title">
            the honest part, <i>no cap.</i>
          </h2>
        </div>
        <div className="fine-print">
          {finePrint.map(([h, p]) => (
            <div key={h} className="fine-item">
              <h3>{h}</h3>
              <p>{p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------ closer */}
      <section className="closer">
        <h2>
          stop trusting.
          <br />
          <mark>start checking.</mark>
        </h2>
        <div className="hero-ctas">
          <Link href="/verifier" className="btn btn-ink">
            open the verifier <span aria-hidden="true">→</span>
          </Link>
          <Link href="/tokens" className="btn btn-ink-ghost">
            vibe-check a token
          </Link>
        </div>
      </section>
    </main>
  );
}
