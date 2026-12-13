"use client";

import Link from "next/link";
import { COINGECKO_API_URL, Logo, SOLANA_URL } from "@/components/Brand";
import { Receipt } from "@/components/Receipt";
import { PredictionDemo } from "@/components/PredictionDemo";
import { STORY } from "@/components/Story";
import "./landing-idea.css";
import { short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { DecisionRow, Status } from "@/lib/types";

const glossary = [
  ["receipt", "a decision's fingerprint, saved on Solana"],
  ["hash", "that fingerprint. change 1 letter, it breaks"],
  ["solana", "public chain. nobody edits it. not even us"],
  ["rug pull", "devs drain the pool. price goes to 0"],
  ["candle", "5 minutes of price in one bar"],
  ["paper trading", "real prices, fake money"],
];

const finePrint = [
  "paper money, real prices",
  "one-tx rugs can't be dodged",
  "small local llm, hard limits win",
  "open source, bad trades included",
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
            that keeps <mark>receipts</mark>.
          </h1>
          <p className="hero-sub">Every move hits Solana before it happens. No edits. No deleting. No cap.</p>
          <div className="hero-ctas">
            <a href="#play" className="btn btn-lime">
              watch it play <span aria-hidden="true">↓</span>
            </a>
            <Link href="/verifier" className="btn btn-ghost">
              check the receipts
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

      {/* ------------------------------------------------ 01 demo */}
      <section className="section" id="play">
        <div className="section-head">
          <p className="kicker">(01) beat the ai</p>
          <h2 className="section-title">
            out-guess <i>the ai.</i>
          </h2>
        </div>
        <PredictionDemo />
      </section>

      {/* ------------------------------------------------ 02 how */}
      <section className="section" id="how">
        <div className="section-head">
          <p className="kicker">(02) how it works</p>
          <h2 className="section-title">
            4 steps. <i>every 5 min.</i>
          </h2>
        </div>
        <ol className="steps">
          {STORY.map((s) => (
            <li key={s.key} className="step">
              <span className="step-n">0{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.plain}</p>
              <Link href={s.href} className="step-link">
                {s.page} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ 03 check */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">(03) don&apos;t trust it</p>
          <h2 className="section-title">
            catch it <i>lying.</i>
          </h2>
        </div>
        <div className="ways">
          <Link href="/verifier" className="way">
            <span className="way-verb">check</span>
            <div className="way-art chain" aria-hidden="true">
              {chain.map((r, i) => (
                <span key={r.seq} className={i === chain.length - 1 ? "on" : ""}>
                  #{r.seq}
                  <small>{short(r.hash, 3)}</small>
                </span>
              ))}
            </div>
            <h3>re-check every receipt</h3>
            <p>Your browser vs. Solana. All {status?.commits ?? "…"} of them.</p>
            <span className="way-go">verify →</span>
          </Link>
          <Link href="/verifier#tamper" className="way">
            <span className="way-verb">break</span>
            <div className="way-art forge" aria-hidden="true">
              <code>health: 42 → 95</code>
              <code>result: loss → win</code>
              <b>✗ doesn&apos;t match solana</b>
            </div>
            <h3>try to fake one</h3>
            <p>Edit a real receipt. Watch it fail.</p>
            <span className="way-go">tamper lab →</span>
          </Link>
          <Link href="/verifier#play" className="way way-hot">
            <span className="way-verb">beat</span>
            <svg className="way-art teaser-candles" viewBox="0 0 360 120" aria-hidden="true">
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
            </svg>
            <h3>beat its calls</h3>
            <p>Draw 3 candles. Closest wins.</p>
            <span className="way-go">play →</span>
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------ 04 words */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">(04) new here?</p>
          <h2 className="section-title">
            words, <i>decoded.</i>
          </h2>
        </div>
        <dl className="glossary">
          {glossary.map(([w, d]) => (
            <div key={w}>
              <dt>{w}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ------------------------------------------------ 05 honest */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">(05) fine print</p>
          <h2 className="section-title">
            the honest part, <i>no cap.</i>
          </h2>
        </div>
        <ul className="honest">
          {finePrint.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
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
            verify it yourself <span aria-hidden="true">→</span>
          </Link>
          <Link href="/verifier#play" className="btn btn-ink-ghost">
            beat the ai
          </Link>
        </div>
      </section>
    </main>
  );
}
