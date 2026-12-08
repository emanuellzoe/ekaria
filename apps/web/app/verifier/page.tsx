"use client";
import { useState } from "react";
import { hashHex } from "@ekaria/shared";
import { usePoll } from "@/lib/usePoll";
import { explorer, short } from "@/lib/api";
import { chainConfigured, readDecisionOnchain } from "@/lib/chain";
import type { DecisionRow } from "@/lib/types";

type Check = { state: "idle" | "checking" | "match" | "mismatch" | "missing" | "error"; detail?: string };

export default function Verifier() {
  const { data, error } = usePoll<DecisionRow[]>("/decisions?limit=100", 15_000);
  const [checks, setChecks] = useState<Record<number, Check>>({});

  const verify = async (row: DecisionRow) => {
    setChecks((c) => ({ ...c, [row.seq]: { state: "checking" } }));
    // 1. hitung ulang hash dari JSON keputusan lengkap (di browser, bukan dari server)
    const local = hashHex(row.decision);
    if (local !== row.hash) {
      setChecks((c) => ({ ...c, [row.seq]: { state: "mismatch", detail: "JSON does not hash to the stored hash" } }));
      return;
    }
    if (!chainConfigured()) {
      setChecks((c) => ({ ...c, [row.seq]: { state: "error", detail: "program id / authority not configured" } }));
      return;
    }
    // 2. baca hash langsung dari akun Decision di Solana
    try {
      const onchain = await readDecisionOnchain(row.seq);
      if (!onchain.exists) return setChecks((c) => ({ ...c, [row.seq]: { state: "missing", detail: onchain.pda } }));
      const commitBeforeTrade = onchain.committedAt * 1000 <= row.decision.timestamp + 120_000;
      setChecks((c) => ({
        ...c,
        [row.seq]:
          onchain.hash === local
            ? { state: "match", detail: `on-chain ${onchain.status}${commitBeforeTrade ? "" : " · commit time looks late"}` }
            : { state: "mismatch", detail: `chain ${short(onchain.hash, 6)} ≠ local ${short(local, 6)}` },
      }));
    } catch (e) {
      setChecks((c) => ({ ...c, [row.seq]: { state: "error", detail: String(e) } }));
    }
  };

  const verifyAll = async () => {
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
            Each decision is hashed and committed to Solana before the agent trades. This page recomputes the hash in your
            browser and reads the on-chain account directly. No login, no trust in the operator.
          </p>
        </div>
        <button onClick={verifyAll} className="rounded-md bg-wind px-4 py-2 text-sm font-medium text-ink">
          Verify all
        </button>
      </div>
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
              <tr key={r.seq} className="border-t border-line align-top">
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
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
