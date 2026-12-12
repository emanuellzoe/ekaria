"use client";

import { Logo } from "@/components/Brand";
import { useEffect, useState } from "react";
import { api, explorer, fmtUsd, short } from "@/lib/api";
import type { DecisionRow, HealthRow } from "@/lib/types";

/** Barcode drawn from the decision hash: each hex digit sets one bar's width. */
export function Barcode({ hash }: { hash: string }) {
  return (
    <div className="barcode" aria-hidden="true">
      {hash.slice(0, 48).split("").map((c, i) => (
        <span key={i} style={{ width: `${(parseInt(c, 16) % 4) + 1}px`, marginRight: `${(parseInt(c, 16) >> 2) + 1}px` }} />
      ))}
    </div>
  );
}

const utc = (ms: number) => new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";

/** The latest real decision, printed like a thermal-paper receipt. */
export function Receipt({ row }: { row: DecisionRow | null }) {
  const [name, setName] = useState<string | null>(null);
  const mint = row?.decision.token;

  useEffect(() => {
    if (!mint) return;
    api<HealthRow>(`/health/${mint}`)
      .then((h) => setName(h.name))
      .catch(() => setName(null));
  }, [mint]);

  if (!row) {
    return (
      <div className="receipt receipt-loading" aria-busy="true">
        <p className="receipt-title">EKARIA ✦ DECISION RECEIPT</p>
        <p className="receipt-muted">printing the latest receipt…</p>
      </div>
    );
  }

  const d = row.decision;
  const lines: [string, string][] = [
    ["TOKEN", name ?? short(d.token, 5)],
    ["MODE", d.mode.toUpperCase()],
    ["REGIME", d.regime],
    ["HEALTH", `${d.inputs?.health.score ?? "–"}/100`],
    ["LIQUIDITY", d.inputs ? fmtUsd(Math.round(d.inputs.pool.liquidityUsd)) : "–"],
    ["ORDER", d.order ? `${d.order.side} $${d.order.sizeUsd.toFixed(2)}` : "none, just watching"],
    ["BRAIN", d.router === "llm" ? `llm · ${d.model ?? "local"}` : "rules"],
  ];

  return (
    <article className="receipt" aria-label={`Latest decision receipt, number ${row.seq}`}>
      <p className="receipt-title">EKARIA ✦ DECISION RECEIPT</p>
      <p className="receipt-muted">
        #{String(row.seq).padStart(4, "0")} · {utc(d.timestamp)}
      </p>
      <hr />
      <dl className="receipt-lines">
        {lines.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <hr />
      <p className="receipt-reason">&ldquo;{d.reason.split(" | ").at(-1)}&rdquo;</p>
      <hr />
      <div className="receipt-lines">
        <div>
          <dt>HASH</dt>
          <dd>{short(row.hash, 8)}</dd>
        </div>
        <div>
          <dt className="receipt-chain">
            <Logo name="solana-mark" height={11} decorative />
            ON SOLANA
          </dt>
          <dd>
            {row.commitSig ? (
              <a href={explorer("tx", row.commitSig)} target="_blank" rel="noreferrer">
                committed ↗
              </a>
            ) : (
              "pending"
            )}
          </dd>
        </div>
      </div>
      <Barcode hash={row.hash} />
      <p className="receipt-thanks">thank u for not trusting us</p>
    </article>
  );
}
