"use client";
import { useEffect, useState } from "react";
import { Stat } from "@/components/Stat";
import { API_URL, fmtUsd, short } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import type { Status } from "@/lib/types";

export default function Console() {
  const { data: s, error } = usePoll<Status>("/status", 5_000);
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => setToken(sessionStorage.getItem("operatorToken") ?? ""), []);

  const control = async (action: "start" | "stop" | "kill") => {
    if (action === "kill" && !confirm("Kill-switch: sell every position to USDC and stop the agent?")) return;
    if (!API_URL || s?.snapshotAt) return setMsg("Controls need the live agent API. This page is showing a snapshot.");
    sessionStorage.setItem("operatorToken", token);
    try {
      const res = await fetch(`${API_URL}/control/${action}`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
      setMsg(res.ok ? `${action}: ok` : `${action}: ${res.status}`);
    } catch {
      setMsg(`${action}: agent unreachable`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Operator console</h1>
        <div className="text-sm">
          {s ? (
            <span className={s.halted ? "text-bad" : s.running ? "text-wind" : "text-warn"}>
              ● {s.halted ? "halted" : s.running ? "running" : "stopped"} · {s.runMode} · {s.preset}
            </span>
          ) : (
            <span className="text-mute">{error ?? "loading…"}</span>
          )}
        </div>
      </div>

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Equity" value={s ? fmtUsd(s.equityUsd) : "–"} hint={s ? `cash ${fmtUsd(s.cashUsd)}` : undefined} />
        <Stat label="Drawdown" value={s ? `${s.drawdownPct.toFixed(2)}%` : "–"} />
        <Stat label="Trades today" value={s?.tradesToday ?? "–"} hint={s ? `${s.blacklisted} token blacklisted` : undefined} />
        <Stat label="Commits / attests" value={s ? `${s.commits} / ${s.attests}` : "–"} hint={s ? `ledger: ${s.ledger} · ${s.commitPolicy}` : undefined} />
      </section>

      {s?.lastError && <p className="rounded-md border border-bad/40 p-3 text-sm text-bad">Last error: {s.lastError}</p>}

      <section>
        <h2 className="mb-3 text-sm text-mute">Positions</h2>
        {s?.positions.length ? (
          <table className="w-full text-sm">
            <tbody>
              {s.positions.map((p) => (
                <tr key={p.mint} className="border-t border-line">
                  <td className="py-2 font-mono">{short(p.mint)}</td>
                  <td className="py-2 uppercase">{p.mode}</td>
                  <td className="py-2">entry {fmtUsd(p.entryPrice)}</td>
                  <td className="py-2">now {fmtUsd(p.priceUsd)}</td>
                  <td className="py-2">{fmtUsd(p.valueUsd)}</td>
                  <td className={`py-2 font-mono ${p.pnlPct >= 0 ? "text-wind" : "text-bad"}`}>{p.pnlPct.toFixed(2)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-mute">No open positions.</p>
        )}
      </section>

      <section className="rounded-lg border border-line bg-panel p-5">
        <h2 className="text-sm text-mute">Controls</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Operator token"
            className="w-64 rounded-md border border-line bg-ink px-3 py-2 text-sm"
          />
          <button onClick={() => control("start")} className="rounded-md border border-wind px-4 py-2 text-sm text-wind">Start</button>
          <button onClick={() => control("stop")} className="rounded-md border border-line px-4 py-2 text-sm">Stop</button>
          <button onClick={() => control("kill")} className="rounded-md bg-bad px-4 py-2 text-sm font-semibold text-ink">Kill-switch</button>
          {msg && <span className="text-xs text-mute">{msg}</span>}
        </div>
      </section>
    </div>
  );
}
