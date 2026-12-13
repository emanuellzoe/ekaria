"use client";

import Link from "next/link";
import { COINGECKO_API_URL, Logo, SOLANA_URL } from "@/components/Brand";
import { PredictionDemo } from "@/components/PredictionDemo";
import { STORY } from "@/components/Story";
import "./landing-idea.css";
import { short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { DecisionRow, Status } from "@/lib/types";

const TAGS: Record<string, string[]> = {
  pick: ["health gate", "coingecko"],
  decide: ["regime brain", "receipt"],
  protect: ["rug shield", "usdc exit"],
  prove: ["verifier", "tamper lab", "game"],
};

const glossary = [
  ["receipt", "a decision's fingerprint, saved on Solana"],
  ["hash", "the fingerprint. change 1 letter, it breaks"],
  ["rug pull", "devs drain the pool. price goes to 0"],
  ["candle", "5 minutes of price in one bar"],
  ["paper trading", "real prices, fake money"],
  ["devnet", "Solana's free test network"],
];

const finePrint = ["paper money, real prices", "one-tx rugs can't be dodged", "small local llm, hard limits win", "open source, bad trades included"];

export default function Landing() {
  const { data: status } = usePoll<Status>("/status", 30_000);
  const { data: stats } = usePoll<{ tokensScored: number; rescues: number }>("/stats", 30_000);
  const { data: rows } = usePoll<DecisionRow[]>("/decisions?limit=5", 30_000);
  const chain = rows ? [...rows].slice(0, 4).reverse() : [];
  const live = status && !status.snapshotAt && status.running;

  const numbers = [
    [stats?.tokensScored?.toLocaleString("en-US"), "tokens scanned"],
    [status?.commits, "receipts on Solana"],
    [stats?.rescues, "rug exits"],
    ["~0.000005", "SOL per receipt"],
  ] as const;

  return (
    <main className="landing">
      {/* ------------------------------------------------ hero */}
      <section className="hero">
        <p className="status-chip">
          <span className={live ? "dot dot-live" : "dot"} aria-hidden="true" />
          {live ? "live" : "recorded"} on Solana devnet
        </p>
        <h1 className="hero-title">
          The AI trader that
          <br />
          <span className="dim">keeps its receipts.</span>
        </h1>
        <p className="hero-sub">Every move hits Solana before it happens. No edits, no deleting.</p>
        <div className="hero-ctas">
          <Link href="/verifier#play" className="btn btn-lime">
            Beat the AI
          </Link>
          <Link href="/verifier" className="btn btn-ghost">
            Check the receipts
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------ product shot: a round, playing itself */}
      <section className="showcase" id="play" aria-label="One round of Beat the AI, playing itself">
        <div className="showcase-frame">
          <PredictionDemo />
        </div>
      </section>

      {/* ------------------------------------------------ built on */}
      <div className="built-on" aria-label="Built with">
        <p>built on</p>
        <div>
          <a href={SOLANA_URL} target="_blank" rel="noreferrer">
            <Logo name="solana-logo" height={18} />
          </a>
          <a href={COINGECKO_API_URL} target="_blank" rel="noreferrer">
            <Logo name="coingecko-api" height={24} />
          </a>
        </div>
      </div>

      {/* ------------------------------------------------ numbers */}
      <dl className="numbers">
        {numbers.map(([v, l]) => (
          <div key={l}>
            <dd>{v ?? "…"}</dd>
            <dt>{l}</dt>
          </div>
        ))}
      </dl>

      {/* ------------------------------------------------ how */}
      <section className="section" id="how">
        <div className="section-head">
          <p className="eyebrow-chip">how it works</p>
          <h2 className="section-title">
            Four steps. <span className="dim">Every 5 minutes.</span>
          </h2>
        </div>
        <ol className="cards cards-4">
          {STORY.map((s) => (
            <li key={s.key}>
              <Link href={s.href} className="card">
                <span className="card-n">0{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.plain}</p>
                <span className="tags">
                  {TAGS[s.key]?.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ check */}
      <section className="section">
        <div className="section-head">
          <p className="eyebrow-chip">don&apos;t trust it</p>
          <h2 className="section-title">
            Three ways to <span className="dim">catch it lying.</span>
          </h2>
        </div>
        <div className="cards cards-3">
          <Link href="/verifier" className="card">
            <div className="card-art chain" aria-hidden="true">
              {chain.map((r, i) => (
                <span key={r.seq} className={i === chain.length - 1 ? "on" : ""}>
                  #{r.seq}
                  <small>{short(r.hash, 3)}</small>
                </span>
              ))}
            </div>
            <h3>Re-check every receipt</h3>
            <p>Your browser vs. Solana. All {status?.commits ?? "…"} of them.</p>
            <span className="tags">
              <span>verify</span>
            </span>
          </Link>
          <Link href="/verifier#tamper" className="card">
            <div className="card-art forge" aria-hidden="true">
              <code>health: 42 → 95</code>
              <code>result: loss → win</code>
              <b>✗ doesn&apos;t match Solana</b>
            </div>
            <h3>Try to fake one</h3>
            <p>Edit a real receipt. Watch it fail.</p>
            <span className="tags">
              <span>tamper lab</span>
            </span>
          </Link>
          <Link href="/verifier#play" className="card">
            <svg className="card-art teaser-candles" viewBox="0 0 360 120" aria-hidden="true">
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
            <h3>Beat its calls</h3>
            <p>Draw 3 candles. Closest wins.</p>
            <span className="tags">
              <span>game</span>
            </span>
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------ words */}
      <section className="section">
        <div className="section-head">
          <p className="eyebrow-chip">new here?</p>
          <h2 className="section-title">
            Words, <span className="dim">decoded.</span>
          </h2>
        </div>
        <dl className="rows">
          {glossary.map(([w, d]) => (
            <div key={w}>
              <dt>{w}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <ul className="honest" aria-label="The honest part">
          {finePrint.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------ closer */}
      <section className="closer">
        <h2>
          Stop trusting.
          <br />
          <span className="dim">Start checking.</span>
        </h2>
        <div className="hero-ctas">
          <Link href="/verifier#play" className="btn btn-lime">
            Beat the AI
          </Link>
          <Link href="/verifier" className="btn btn-ghost">
            Verify it yourself
          </Link>
        </div>
      </section>
    </main>
  );
}
