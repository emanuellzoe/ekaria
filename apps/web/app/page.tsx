"use client";

import Link from "next/link";
import { COINGECKO_API_URL, Logo, SOLANA_URL } from "@/components/Brand";
import { PredictionDemo } from "@/components/PredictionDemo";
import { HeroPrint } from "@/components/HeroPrint";
import { useEffect, useState } from "react";
import "./landing-idea.css";
import { short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { DecisionRow, HealthRow, Status } from "@/lib/types";

const STEPS = [
  ["scan", "scores every token 0–100"],
  ["seal", "writes the receipt to Solana"],
  ["trade", "only then makes the move"],
  ["run", "bails to USDC if it smells a rug"],
];

export default function Landing() {
  const { data: status } = usePoll<Status>("/status", 30_000);
  const { data: stats } = usePoll<{ tokensScored: number; rescues: number }>("/stats", 30_000);
  const { data: rows } = usePoll<DecisionRow[]>("/decisions?limit=5", 30_000);
  const { data: health } = usePoll<HealthRow[]>("/health?q=", 120_000);

  const [icons, setIcons] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch("/token-icons.json")
      .then((r) => (r.ok ? r.json() : {}))
      .then(setIcons)
      .catch(() => {});
  }, []);

  const latest = rows?.[0] ?? null;
  const chain = rows ? [...rows].slice(0, 4).reverse() : [];
  const seen = new Set<string>();
  const named = (health ?? []).filter((h) => h.name && !seen.has(h.name.split(" / ")[0]!) && seen.add(h.name.split(" / ")[0]!));
  const tape = [...named.filter((h) => icons[h.mint]), ...named.filter((h) => !icons[h.mint])].slice(0, 18);

  return (
    <main className="landing">
      {/* ------------------------------------------------ hero */}
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <h1>
              ai trades.
              <br />
              <span className="lime">receipts</span>
              <br />
              don&apos;t lie.
            </h1>
            <p>
              Ekaria is an AI bot for small Solana tokens. Every move gets written on-chain <b>before</b> it happens, so its
              track record can&apos;t be faked.
            </p>
            <div className="hero-actions">
              <Link href="/verifier#play" className="cta">
                Beat the AI <span aria-hidden="true">→</span>
              </Link>
              <Link href="/verifier" className="cta-link">
                check the receipts
              </Link>
            </div>
          </div>

          <HeroPrint row={latest} />
        </div>
        <p className="mega" aria-hidden="true">
          ekaria
        </p>
      </section>

      {/* ------------------------------------------------ live health tape */}
      <div className="tape" aria-label="Latest token health scores">
        <div className="tape-track">
          {[0, 1].map((k) => (
            <span key={k} aria-hidden={k === 1}>
              {(tape.length ? tape : [{ name: "loading", score: 0, mint: "x" } as HealthRow]).map((h) => (
                <span key={h.mint + k} className="tape-item">
                  {icons[h.mint] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={icons[h.mint]} alt="" width={30} height={30} loading="lazy" />
                  ) : (
                    <span className="tape-ph">{h.name[0]}</span>
                  )}
                  {h.name.split(" / ")[0]} <b className={h.score >= 75 ? "ok" : "no"}>{h.score}</b>
                  <i aria-hidden="true">✦</i>
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* ------------------------------------------------ bento */}
      <section className="bento" id="how">
        <article className="tile t-game" id="play">
          <header>
            <h2>can you out-guess it?</h2>
            <Link href="/verifier#play" className="tile-go">
              play for real →
            </Link>
          </header>
          <PredictionDemo />
        </article>

        <Link href="/tokens" className="tile t-num">
          <span className="tile-k">tokens scanned</span>
          <b className="big">{stats?.tokensScored?.toLocaleString("en-US") ?? "…"}</b>
          <span className="tile-s">under 75 health? it won&apos;t touch it.</span>
          <span className="bars" aria-hidden="true">
            {[96, 88, 79, 62, 44, 21, 12].map((v) => (
              <i key={v} className={v >= 75 ? "ok" : ""} style={{ height: `${v}%` }} />
            ))}
          </span>
        </Link>

        <Link href="/verifier" className="tile t-lime">
          <span className="tile-k">receipts on Solana</span>
          <b className="big">{status?.commits ?? "…"}</b>
          <span className="tile-s">every single one checkable. →</span>
        </Link>

        <Link href="/feed" className="tile t-rug">
          <span className="tile-k">rug exits</span>
          <b className="big">{stats?.rescues ?? "…"}</b>
          <span className="tile-s">pool started draining → sold to USDC.</span>
        </Link>

        <Link href="/verifier#tamper" className="tile t-art">
          <span className="tile-k">try to fake one</span>
          <div className="forge" aria-hidden="true">
            <code>health 42 → 95</code>
            <code>loss → win</code>
            <b>✗ hash doesn&apos;t match</b>
          </div>
          <span className="tile-s">edit a real receipt. watch it break. →</span>
        </Link>

        <Link href="/verifier" className="tile t-art">
          <span className="tile-k">re-check everything</span>
          <div className="links" aria-hidden="true">
            {chain.map((r, i) => (
              <span key={r.seq} className={i === chain.length - 1 ? "on" : ""}>
                #{r.seq}
                <small>{short(r.hash, 3)}</small>
              </span>
            ))}
          </div>
          <span className="tile-s">your browser vs. Solana. →</span>
        </Link>

        <article className="tile t-steps">
          <span className="tile-k">every 5 minutes</span>
          <ol>
            {STEPS.map(([v, d], i) => (
              <li key={v}>
                <b>
                  <em>0{i + 1}</em> {v}
                </b>
                <span>{d}</span>
              </li>
            ))}
          </ol>
        </article>
      </section>

      {/* ------------------------------------------------ closer */}
      <section className="closer">
        <h2>
          stop trusting.
          <br />
          <span className="lime">start checking.</span>
        </h2>
        <div className="hero-actions">
          <Link href="/verifier#play" className="cta">
            Beat the AI <span aria-hidden="true">→</span>
          </Link>
          <Link href="/verifier" className="cta-link">
            verify it yourself
          </Link>
        </div>
        <div className="closer-foot">
          <p>paper money, real prices · Solana devnet · open source</p>
          <div>
            <a href={SOLANA_URL} target="_blank" rel="noreferrer">
              <Logo name="solana-logo" height={16} />
            </a>
            <a href={COINGECKO_API_URL} target="_blank" rel="noreferrer">
              <Logo name="coingecko-api" height={22} />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
