"use client";

import Link from "next/link";
import { COINGECKO_API_URL, Logo, SOLANA_URL } from "@/components/Brand";
import { Receipt } from "@/components/Receipt";
import { BeatTheAI } from "@/components/BeatTheAI";
import { STORY } from "@/components/Story";
import "./landing-idea.css";
import { short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { DecisionRow, Status } from "@/lib/types";

const problems = [
  ["small tokens are wild.", "Thousands of new Solana tokens launch every day. Many are scams built to crash: a rug pull."],
  ["ai bots say “trust me”.", "Trading bots post great track records. Screenshots can be faked, losing trades quietly deleted."],
  ["so you can't tell.", "Is the bot good, or just good at hiding? Today there's no way to check."],
];

const glossary = [
  ["receipt", "A short fingerprint of a decision (what the agent saw, decided and why) saved on Solana before it acts. Change one letter of the decision and the fingerprint no longer matches."],
  ["hash", "That fingerprint. A one-way math function: easy to compute, impossible to fake."],
  ["solana", "A public blockchain. Anything written there stays, with a timestamp, and nobody (not even us) can edit it."],
  ["rug pull", "When a token's creators pull the money out of its pool. Price crashes, holders can't sell."],
  ["candle", "5 minutes of price in one bar: where it opened and closed, plus its high and low."],
  ["paper trading", "Real prices, fake money. The agent trades for real in simulation, so nobody's funds are at risk."],
  ["devnet", "Solana's free test network. Same rules as the real one, no real money."],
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
            Ekaria is an AI bot that trades small Solana tokens. Before every move, it writes a receipt on Solana: what it
            saw, what it decided and why. Receipts can&apos;t be edited or deleted, so its track record can&apos;t be faked.{" "}
            <em>No vibes. Just receipts.</em>
          </p>
          <div className="hero-ctas">
            <a href="#play" className="btn btn-lime">
              beat the ai <span aria-hidden="true">↓</span>
            </a>
            <a href="#how" className="btn btn-ghost">
              how it works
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

      {/* ------------------------------------------------ play, right here */}
      <section className="section" id="play">
        <div className="section-head">
          <p className="kicker">try it now · no wallet, no sign-up</p>
          <h2 className="section-title">
            draw the next 3 candles. <i>beat the ai.</i>
          </h2>
          <p className="section-sub">
            A candle is 5 minutes of a token&apos;s price. The agent predicts the next three and seals its call on Solana
            before they happen. Drag the lime bars to draw yours, lock it, and see who was closer.
          </p>
        </div>
        <BeatTheAI lazy fallbackToPractice />
      </section>

      {/* ------------------------------------------------ problem */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">the problem, in 10 seconds</p>
          <h2 className="section-title">
            ai traders want your <i>trust.</i>
          </h2>
        </div>
        <ol className="problem">
          {problems.map(([h, p], i) => (
            <li key={h}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <h3>{h}</h3>
              <p>{p}</p>
            </li>
          ))}
        </ol>
        <p className="problem-answer">
          Ekaria&apos;s answer: <mark>a bot that can&apos;t lie about its past</mark>, because it writes everything down on
          Solana first.
        </p>
      </section>

      {/* ------------------------------------------------ how it works */}
      <section className="section" id="how">
        <div className="section-head">
          <p className="kicker">how it works</p>
          <h2 className="section-title">
            four steps, every <i>5 minutes.</i>
          </h2>
          <p className="section-sub">Each step has its own page, so you can watch it happen.</p>
        </div>
        <ol className="steps">
          {STORY.map((s) => (
            <li key={s.key} className="step">
              <span className="step-n">0{s.n}</span>
              <h3>{s.title}</h3>
              <span className="step-tag">{s.tag}</span>
              <p>{s.plain}</p>
              <Link href={s.href} className="step-link">
                see {s.page} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------------ three ways to check */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">step 4, up close</p>
          <h2 className="section-title">
            three ways to catch it <i>lying.</i>
          </h2>
          <p className="section-sub">
            You don&apos;t have to take our word for any of this. Pick one, it takes a minute.
          </p>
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
            <p>
              Your browser rebuilds each receipt and compares it with Solana. All {status?.commits ?? "…"} of them, chained
              together, so one missing or edited decision breaks the chain.
            </p>
            <span className="way-go">open the verifier →</span>
          </Link>
          <Link href="/verifier#tamper-title" className="way">
            <span className="way-verb">break</span>
            <div className="way-art forge" aria-hidden="true">
              <code>health: 42 → 95</code>
              <code>result: loss → win</code>
              <b>✗ doesn&apos;t match solana</b>
            </div>
            <h3>try to fake one</h3>
            <p>
              The Tamper Lab lets you edit a real receipt: turn a loss into a win, pump a score. Watch the fingerprint stop
              matching. Edits never leave your browser.
            </p>
            <span className="way-go">open the tamper lab →</span>
          </Link>
          <a href="#play" className="way way-hot">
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
            <h3>beat its predictions</h3>
            <p>
              The agent predicts the next 3 price candles and seals its call on Solana before they happen. Draw yours. Closest
              to reality wins. A game, and the proof that it can&apos;t change its mind afterwards.
            </p>
            <span className="way-go">play it above ↑</span>
          </a>
        </div>
      </section>

      {/* ------------------------------------------------ glossary */}
      <section className="section">
        <div className="section-head">
          <p className="kicker">words, decoded</p>
          <h2 className="section-title">
            new to crypto? <i>start here.</i>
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
