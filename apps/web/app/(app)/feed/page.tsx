"use client";
import { usePoll } from "@/lib/usePoll";
import { PageIntro } from "@/components/Story";
import { explorer, fmtUsd, short } from "@/lib/api";
import type { RescueEvent } from "@/lib/types";

const TRIGGER: Record<string, string> = {
  liquidity_drop: "Liquidity pulled",
  health_drop: "Health score collapsed",
  sell_pressure: "Sell pressure",
  data_unavailable: "Pool data unavailable",
  kill_switch: "Operator kill-switch",
};

export default function Feed() {
  const { data, error } = usePoll<RescueEvent[]>("/rescues", 5_000);
  return (
    <div className="space-y-6">
      <PageIntro
        step="protect"
        title={<>rug exits, <i>logged.</i></>}
        why={<>A <b>rug pull</b> is when the people behind a token pull the money out of its trading pool, so the price crashes and holders can&apos;t sell. Rug Shield watches every pool the agent holds and sells to USDC (a dollar-pegged coin) the moment that money starts leaving. Every escape lands here and on Solana.</>}
      />
      {error && <p className="text-sm text-bad">{error}</p>}
      <p className="max-w-2xl text-sm text-mute">
        <b className="text-paper">The exact rules:</b>{" "}
        Rug Shield polls every pool the agent holds and sells to USDC when liquidity drops &gt;30% in 5 minutes, the health
        score falls below 40, or sells exceed 80% of recent trades. It reduces losses on gradual rugs and dumps; a liquidity
        pull inside a single transaction cannot be front-run. Exits skip the pre-trade commit for speed and are recorded
        on-chain right after. Rescued tokens are blacklisted.
      </p>
      {data?.length === 0 && <p className="text-mute">No rescues yet.</p>}
      <div className="space-y-3">
        {data?.map((r) => {
          const liqDrop = r.liqBefore > 0 ? ((r.liqBefore - r.liqAfter) / r.liqBefore) * 100 : 0;
          const saved = r.priceAfter1h != null && r.exitPrice > 0 ? ((r.exitPrice - r.priceAfter1h) / r.exitPrice) * 100 : null;
          return (
            <div key={r.seq} className="rounded-lg border border-bad/40 bg-panel p-5">
              <div className="flex justify-between">
                <div className="font-medium text-bad">
                  {TRIGGER[r.trigger] ?? r.trigger}
                  {r.replay && <span className="ml-2 rounded bg-warn/20 px-1.5 py-0.5 text-xs text-warn">REPLAY · historical data</span>}
                </div>
                <div className="text-xs text-mute">{new Date(r.timestamp).toLocaleString()}</div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-sm md:grid-cols-4">
                <div>token {short(r.mint)}</div>
                <div>liq {fmtUsd(r.liqBefore)} → {fmtUsd(r.liqAfter)} ({liqDrop.toFixed(0)}%)</div>
                <div>exit {fmtUsd(r.exitPrice)}</div>
                <div>{saved == null ? "+1h pending" : `+1h: ${saved >= 0 ? "avoided" : "missed"} ${Math.abs(saved).toFixed(1)}%`}</div>
              </div>
              {r.txSig && (
                <a href={explorer("tx", r.txSig)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-wind">
                  on-chain record ↗
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
