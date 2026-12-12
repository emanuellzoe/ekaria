"use client";

import Link from "next/link";
import { PageIntro } from "@/components/Story";
import { usePoll } from "@/lib/usePoll";
import { explorer, fmtUsd, short } from "@/lib/api";
import type { DecisionRow, Status } from "@/lib/types";

const steps = [
  ["Health Gate", "Score pools using CoinGecko market data."],
  ["Regime Brain", "Choose Trend, Grid, or Halt."],
  ["Proof Layer", "Commit a hash before a normal order."],
  ["Rug Shield", "Monitor held pools for emergency exits."],
];

export default function Home() {
  const { data: status, error } = usePoll<Status>("/status");
  const { data: stats, error: statsError } = usePoll<{ tokensScored: number; rescues: number }>(error ? null : "/stats", 30_000);
  const { data: decisions, error: decisionError } = usePoll<DecisionRow[]>(error ? null : "/decisions?limit=5");
  const s = error ? null : status;
  const state = error ? "Offline" : !s ? "Connecting" : s.snapshotAt ? "Snapshot" : s.halted ? "Halted" : s.running ? "Running" : "Stopped";
  const rows = error || decisionError ? null : decisions;
  const metrics = [
    ["Decisions recorded", s?.commits, s ? `${s.attests} attested` : "Agent ledger"],
    ["Tokens scored", error || statsError ? null : stats?.tokensScored, "Health Gate"],
    ["Rescues recorded", error || statsError ? null : stats?.rescues, "Rug Shield"],
    ["Drawdown", s ? `${s.drawdownPct.toFixed(1)}%` : null, s ? `${fmtUsd(s.equityUsd)} equity` : "Portfolio risk"],
  ];

  return (
    <div className="overview">
      <PageIntro
        step="decide"
        title={<>what the agent is <i>doing</i></>}
        why={<>Every 5 minutes the agent picks a healthy token, reads its chart and chooses a plan: <b>trend</b> (ride the move), <b>grid</b> (buy low, sell high inside a range) or <b>halt</b> (stay out). Each row below is one of those decisions, and each one was written to Solana as a receipt before anything happened. Money here is simulated (paper trading); prices are real.</>}
      >
        <Link href="/verifier" className="proof-button">Check the receipts <span aria-hidden="true">→</span></Link>
      </PageIntro>
      <div className="status-strip" aria-live="polite">
        <strong data-live={state === "Running"}><i aria-hidden="true" />{state}</strong>
        <span>{s ? `${s.runMode} mode · ${s.ledger} ledger` : error ? "Agent API unavailable. No live metrics shown." : "Waiting for agent API…"}</span>
        {s?.lastCycleAt ? <span className="cycle-time">Last cycle {new Date(s.lastCycleAt).toLocaleTimeString()}</span> : null}
      </div>
      <dl className="monitor-metrics">
        {metrics.map(([name, value, hint]) => <div key={name}><dt>{name}</dt><dd>{value ?? "—"}</dd><dd className="metric-hint">{hint}</dd></div>)}
      </dl>
      <div className="monitor-grid">
        <section className="monitor-panel min-w-0" aria-labelledby="activity-title">
          <div className="panel-heading"><div><p className="eyebrow">LEDGER / ACTIVITY</p><h2 id="activity-title">Recent decisions</h2></div><Link href="/verifier" className="small-link">View ledger <span aria-hidden="true">→</span></Link></div>
          {rows?.length ? <div className="overflow-x-auto"><table className="decision-table"><thead><tr><th scope="col">Seq.</th><th scope="col">Token</th><th scope="col">Mode</th><th scope="col">Proof</th></tr></thead><tbody>
            {rows.map(({ seq, decision, commitSig }) => <tr key={seq}><td>#{seq}</td><td>{short(decision.token, 5)}</td><td className="capitalize">{decision.mode}</td><td>{commitSig ? <a href={explorer("tx", commitSig)} target="_blank" rel="noreferrer" className="small-link" aria-label={`Solana transaction for decision ${seq}`}>Transaction ↗</a> : "Local only"}</td></tr>)}
          </tbody></table></div> : <div className="activity-empty">
            <div className="ledger-glyph" aria-hidden="true">≡</div>
            <p>{error || decisionError ? "Decision stream unavailable" : rows ? "No decisions recorded" : "Loading decisions…"}</p>
            <p className="text-mute text-sm">{error || decisionError ? "Decisions will appear when the agent API is available." : rows ? "Each recorded decision will appear here with its proof." : "Fetching recent ledger activity."}</p>
          </div>}
          {s?.lastMode && <div className="latest-route"><p className="eyebrow">LAST ROUTE / {s.lastMode.router}</p><p><strong className="capitalize">{s.lastMode.mode}</strong> · {s.lastMode.token}</p><p className="text-mute text-sm">{s.lastMode.reason}</p></div>}
          {s?.lastError && <p className="latest-route text-sm text-warn">Last cycle reported an error. Check the agent logs.</p>}
        </section>
        <section className="monitor-panel" aria-labelledby="pipeline-title">
          <div className="panel-heading"><div><p className="eyebrow">AGENT LOGIC</p><h2 id="pipeline-title">Decision pipeline</h2></div></div>
          <ol className="pipeline">{steps.map(([name, description], i) => <li key={name}><span className="step-number">0{i + 1}</span><div><h3>{name}</h3><p>{description}</p></div></li>)}</ol>
        </section>
      </div>
    </div>
  );
}
