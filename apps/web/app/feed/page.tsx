"use client";
import { usePoll } from "@/lib/usePoll";
import { explorer, fmtUsd, short } from "@/lib/api";
import type { RescueEvent } from "@/lib/types";

const TRIGGER: Record<string, string> = {
  liquidity_drop: "Liquidity pulled",
  health_drop: "Health score collapsed",
  sell_pressure: "Sell pressure",
  data_unavailable: "Pool data unavailable",
};

export default function Feed() {
  const { data, error } = usePoll<RescueEvent[]>("/rescues", 5_000);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Rug Shield feed</h1>
      {error && <p className="text-sm text-bad">{error}</p>}
      {data?.length === 0 && <p className="text-mute">No rescues yet. Rug Shield watches every pool the agent holds.</p>}
      <div className="space-y-3">
        {data?.map((r) => {
          const liqDrop = r.liqBefore > 0 ? ((r.liqBefore - r.liqAfter) / r.liqBefore) * 100 : 0;
          const saved = r.priceAfter1h != null && r.exitPrice > 0 ? ((r.exitPrice - r.priceAfter1h) / r.exitPrice) * 100 : null;
          return (
            <div key={r.seq} className="rounded-lg border border-bad/40 bg-panel p-5">
              <div className="flex justify-between">
                <div className="font-medium text-bad">{TRIGGER[r.trigger] ?? r.trigger}</div>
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
