"use client";
import { useState } from "react";
import { api, explorer, short } from "@/lib/api";
import type { HealthRow } from "@/lib/types";
import { CoinGeckoCredit } from "@/components/Brand";
import { PageIntro } from "@/components/Story";

const color = (s: number) => (s >= 75 ? "text-wind" : s >= 60 ? "text-warn" : "text-bad");
const FACTOR_LABEL: Record<string, string> = {
  liquidity: "Liquidity",
  volumeRatio: "Volume / liquidity",
  age: "Pool age",
  volatility: "Volatility",
  flow: "Buy / sell flow",
};

export default function Tokens() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<HealthRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    try {
      setRows(await api<HealthRow[]>(`/health?q=${encodeURIComponent(q)}`));
      setErr(null);
    } catch (x) {
      setErr(String(x));
    }
  };

  return (
    <div className="space-y-6">
      <PageIntro
        step="pick"
        title={<>is this token <i>safe?</i></>}
        why={<>Most small Solana tokens are traps: thin pools, fake volume, or creators ready to pull the money. Before trading, the agent gives every pool a health score from 0 to 100 using CoinGecko data. Below its bar (75 on the &ldquo;safe&rdquo; setting it runs now), it won&apos;t touch it. Search any token to see its score and why.</>}
      >
        <CoinGeckoCredit height={20} />
      </PageIntro>
      <form onSubmit={search} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Token name or mint address"
          className="flex-1 rounded-md border border-line bg-panel px-3 py-2 outline-none focus:border-wind"
        />
        <button className="rounded-md bg-wind px-4 py-2 font-medium text-ink">Check</button>
      </form>
      {err && <p className="text-sm text-bad">{err}</p>}
      {rows?.length === 0 && <p className="text-mute">Not scored yet. The agent scores trending, new and top Solana pools every cycle.</p>}
      <div className="space-y-3">
        {rows?.map((r) => {
          const f = JSON.parse(r.factors_json) as Record<string, number>;
          return (
            <div key={r.mint} className="rounded-lg border border-line bg-panel p-5">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <div className="font-medium">{r.name}</div>
                  <a href={explorer("address", r.mint)} target="_blank" rel="noreferrer" className="font-mono text-xs text-mute hover:text-wind">
                    {short(r.mint, 6)}
                  </a>
                </div>
                <div className={`font-mono text-3xl ${color(r.score)}`}>{r.score}</div>
              </div>
              <p className="mt-3 text-sm">{r.reason}</p>
              <div className="mt-4 grid grid-cols-5 gap-2">
                {Object.entries(f).map(([k, v]) => (
                  <div key={k}>
                    <div className="h-1.5 rounded bg-line">
                      <div className="h-1.5 rounded bg-wind" style={{ width: `${Math.round(v * 100)}%` }} />
                    </div>
                    <div className="mt-1 text-[11px] text-mute">{FACTOR_LABEL[k] ?? k}</div>
                  </div>
                ))}
              </div>
              {r.score < 60 && <div className="mt-3 text-xs text-bad">Rejected: the agent will not open a position.</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
