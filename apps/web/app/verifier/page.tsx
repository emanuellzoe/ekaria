"use client";
import { Fragment, useState } from "react";
import { bytesToHex, chainHead, hashBytes, hashHex } from "@ekaria/shared";
import { api, explorer, short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import { chainConfigured, readAgentOnchain, readCommitEvent } from "@/lib/chain";
import type { DecisionRow } from "@/lib/types";

type Check = { state: "idle" | "checking" | "match" | "mismatch" | "missing" | "error"; detail?: string };
type ChainCheck = { state: "idle" | "checking" | "match" | "mismatch" | "error"; detail: string };

/** Ambil semua keputusan 0..n-1 dari API (berhalaman), urut naik. */
async function fetchAll(n: number): Promise<DecisionRow[]> {
  const rows: DecisionRow[] = [];
  let before: number | undefined = n;
  while (before !== undefined && before > 0) {
    const page: DecisionRow[] = await api<DecisionRow[]>(`/decisions?limit=200&before=${before}`);
    if (page.length === 0) break;
    rows.push(...page);
    before = page[page.length - 1]!.seq;
  }
  return rows.sort((a, b) => a.seq - b.seq);
}

export default function Verifier() {
  const { data, error } = usePoll<DecisionRow[]>("/decisions?limit=100", 15_000);
  const [checks, setChecks] = useState<Record<number, Check>>({});
  const [chain, setChain] = useState<ChainCheck>({ state: "idle", detail: "" });

  const set = (seq: number, c: Check) => setChecks((x) => ({ ...x, [seq]: c }));

  /** Satu keputusan: hitung ulang hash di browser, lalu cocokkan dengan event di transaksi commit-nya. */
  const verify = async (row: DecisionRow) => {
    set(row.seq, { state: "checking" });
    const local = hashHex(row.decision);
    if (local !== row.hash) return set(row.seq, { state: "mismatch", detail: "JSON does not hash to the stored hash" });
    if (!chainConfigured()) return set(row.seq, { state: "error", detail: "program id / authority not configured" });
    if (!row.commitSig) return set(row.seq, { state: "missing", detail: "no commit transaction recorded" });
    try {
      const ev = await readCommitEvent(row.commitSig);
      if (!ev) return set(row.seq, { state: "missing", detail: "commit event not found in transaction" });
      if (ev.failed) return set(row.seq, { state: "mismatch", detail: "commit transaction failed" });
      if (ev.seq !== row.seq) return set(row.seq, { state: "mismatch", detail: `event seq ${ev.seq} ≠ ${row.seq}` });
      if (ev.hash !== local) return set(row.seq, { state: "mismatch", detail: `chain ${short(ev.hash, 6)} ≠ local ${short(local, 6)}` });
      const late = ev.committedAt * 1000 > row.decision.timestamp + 120_000;
      set(row.seq, { state: "match", detail: `committed ${new Date(ev.committedAt * 1000).toLocaleString()}${late ? " · commit time looks late" : ""}` });
    } catch (e) {
      set(row.seq, { state: "error", detail: String(e) });
    }
  };

  /** Seluruh riwayat: hitung ulang rantai hash dari semua keputusan dan cocokkan dengan Agent.head on-chain. */
  const verifyChain = async () => {
    if (!chainConfigured()) return setChain({ state: "error", detail: "program id / authority not configured" });
    setChain({ state: "checking", detail: "reading agent account…" });
    try {
      const agent = await readAgentOnchain();
      if (!agent) return setChain({ state: "error", detail: "agent account not found" });
      const rows = await fetchAll(agent.commitCount);
      const gap = rows.findIndex((r, i) => r.seq !== i);
      if (rows.length === 0 || gap !== -1)
        return setChain({ state: "mismatch", detail: `missing decisions${gap !== -1 ? ` (gap at #${gap})` : ""}` });
      const head = bytesToHex(chainHead(rows.map((r) => hashBytes(r.decision))));

      if (rows.length === agent.commitCount) {
        return setChain(
          head === agent.head
            ? { state: "match", detail: `all ${agent.commitCount} decisions match the on-chain head ${short(head, 6)}. None deleted, edited or reordered.` }
            : { state: "mismatch", detail: `recomputed head ${short(head, 6)} ≠ on-chain ${short(agent.head, 6)}` },
        );
      }
      // Data ini (mis. snapshot) berhenti sebelum ujung rantai saat ini: cocokkan dengan head yang
      // tercatat on-chain di event commit keputusan terakhirnya.
      const last = rows[rows.length - 1]!;
      const ev = last.commitSig ? await readCommitEvent(last.commitSig) : null;
      if (!ev || ev.failed) return setChain({ state: "error", detail: `could not read the commit event of #${last.seq}` });
      setChain(
        ev.head === head
          ? {
              state: "match",
              detail: `decisions #0–#${last.seq} match the on-chain head ${short(head, 6)} recorded at #${last.seq}. None deleted, edited or reordered. The chain has since grown to ${agent.commitCount} decisions.`,
            }
          : { state: "mismatch", detail: `recomputed head ${short(head, 6)} ≠ on-chain head at #${last.seq} ${short(ev.head, 6)}` },
      );
    } catch (e) {
      setChain({ state: "error", detail: String(e) });
    }
  };

  const verifyAll = async () => {
    await verifyChain();
    for (const r of data ?? []) await verify(r);
  };

  const badge = (c?: Check) => {
    if (!c || c.state === "idle") return null;
    const cls = { checking: "text-mute", match: "text-wind", mismatch: "text-bad", missing: "text-warn", error: "text-warn", idle: "" }[c.state];
    const label = { checking: "checking…", match: "✓ match", mismatch: "✗ mismatch", missing: "not on-chain", error: "error", idle: "" }[c.state];
    return (
      <span className={`text-xs ${cls}`} title={c.detail}>
        {label}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Verifier</h1>
          <p className="mt-1 max-w-2xl text-sm text-mute">
            Each decision (the CoinGecko data it used, the health factors, indicator values and the planned order) is hashed
            and committed to Solana before the agent trades. This page recomputes the hash in your browser and reads the
            commit transaction on Solana. &quot;Verify all&quot; also folds every decision into a hash chain and compares it with the
            agent&apos;s on-chain head, so a deleted, edited or reordered decision is caught. No login, no trust in the operator.
            Paper fills are labelled.
          </p>
          <p className="mt-2 max-w-2xl text-xs text-mute">
            Decisions #0–#35 carry reasons in Indonesian, the agent&apos;s language at the time. They are shown unchanged:
            the text is part of each committed hash, so translating it would break the proof.
          </p>
        </div>
        <button onClick={verifyAll} className="rounded-md bg-wind px-4 py-2 text-sm font-medium text-ink">
          Verify all
        </button>
      </div>
      {chain.state !== "idle" && (
        <p
          className={`rounded-lg border border-line px-4 py-3 text-sm ${
            { checking: "text-mute", match: "text-wind", mismatch: "text-bad", error: "text-warn", idle: "" }[chain.state]
          }`}
        >
          {chain.state === "match" ? "✓ Chain intact: " : chain.state === "mismatch" ? "✗ Chain broken: " : ""}
          {chain.detail}
        </p>
      )}
      {error && <p className="text-sm text-bad">{error}</p>}
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-sm">
          <thead className="bg-panel text-left text-xs text-mute">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Mode</th>
              <th className="px-3 py-2">Token</th>
              <th className="px-3 py-2">Outcome</th>
              <th className="px-3 py-2">Hash</th>
              <th className="px-3 py-2">Tx</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {data?.map((r) => (
              <Fragment key={r.seq}>
              <tr className="border-t border-line align-top">
                <td className="px-3 py-2 font-mono">{r.seq}</td>
                <td className="px-3 py-2 text-xs text-mute">{new Date(r.decision.timestamp).toLocaleString()}</td>
                <td className="px-3 py-2 uppercase">{r.decision.mode}</td>
                <td className="px-3 py-2 font-mono text-xs">{short(r.decision.token)}</td>
                <td className="px-3 py-2 text-xs">
                  {r.outcome ? `${r.outcome.side}${r.outcome.sizeUsd ? ` $${r.outcome.sizeUsd.toFixed(2)}` : ""}${r.outcome.pnlBps ? ` · ${(r.outcome.pnlBps / 100).toFixed(2)}%` : ""}${r.outcome.simulated ? " (paper)" : ""}` : "pending"}
                </td>
                <td className="px-3 py-2 font-mono text-xs">{short(r.hash, 6)}</td>
                <td className="space-x-2 px-3 py-2 text-xs">
                  {r.commitSig && <a className="text-wind" href={explorer("tx", r.commitSig)} target="_blank" rel="noreferrer">commit</a>}
                  {r.attestSig && <a className="text-wind" href={explorer("tx", r.attestSig)} target="_blank" rel="noreferrer">attest</a>}
                  {r.outcome?.swapSig && <a className="text-wind" href={explorer("tx", r.outcome.swapSig)} target="_blank" rel="noreferrer">swap</a>}
                </td>
                <td className="px-3 py-2 text-right">
                  {badge(checks[r.seq]) ?? (
                    <button onClick={() => verify(r)} className="text-xs text-mute hover:text-wind">
                      verify
                    </button>
                  )}
                </td>
              </tr>
              <tr>
                <td colSpan={8} className="px-3 pb-3">
                  <details className="text-xs text-mute">
                    <summary className="cursor-pointer hover:text-wind">
                      inputs · score {r.decision.inputs?.health.score ?? "–"} · liq $
                      {Math.round(r.decision.inputs?.pool.liquidityUsd ?? 0).toLocaleString("en-US")} · {r.decision.router}
                      {r.decision.order ? ` · order: ${r.decision.order.side} (${r.decision.order.reason})` : " · no order"}
                    </summary>
                    <p className="mt-2 text-white/80">{r.decision.reason}</p>
                    <pre className="mt-2 max-h-72 overflow-auto rounded bg-panel p-3 font-mono text-[11px]">{JSON.stringify(r.decision, null, 2)}</pre>
                  </details>
                </td>
              </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
