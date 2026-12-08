"use client";
import Link from "next/link";
import { Stat } from "@/components/Stat";
import { usePoll } from "@/lib/usePoll";
import { fmtUsd } from "@/lib/api";
import type { Status } from "@/lib/types";

const MODE_COLOR: Record<string, string> = { trend: "text-wind", grid: "text-sky-300", halt: "text-warn" };

export default function Home() {
  const { data: s, error } = usePoll<Status>("/status");
  const { data: stats } = usePoll<{ n: number; a: number; tokensScored: number; rescues: number }>("/stats", 30_000);

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-3xl font-semibold tracking-tight">
          An AI agent for long-tail Solana tokens, <span className="text-wind">with a verifiable track record</span>
        </h1>
        <p className="mt-3 max-w-2xl text-mute">
          Health Gate filters unhealthy tokens. Regime Brain switches between Trend, Grid and Halt. Every decision is
          committed on-chain before it trades, and Rug Shield exits the moment liquidity is pulled.
        </p>
      </section>

      {error && <p className="text-sm text-bad">Agent API unreachable: {error}</p>}

      <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="On-chain commits" value={stats?.n ?? "–"} hint={`${stats?.a ?? 0} attested`} />
        <Stat label="Tokens scored" value={stats?.tokensScored ?? "–"} />
        <Stat label="Rug Shield rescues" value={stats?.rescues ?? "–"} />
        <Stat label="Drawdown" value={s ? `${s.drawdownPct.toFixed(1)}%` : "–"} hint={s ? `equity ${fmtUsd(s.equityUsd)}` : undefined} />
      </section>

      {s?.lastMode && (
        <section className="rounded-lg border border-line bg-panel p-5">
          <div className="text-xs text-mute">Current mode · {s.lastMode.token} · via {s.lastMode.router}</div>
          <div className={`mt-1 text-2xl font-semibold uppercase ${MODE_COLOR[s.lastMode.mode] ?? ""}`}>{s.lastMode.mode}</div>
          <p className="mt-2 text-sm text-mute">{s.lastMode.reason}</p>
        </section>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        <Link href="/tokens" className="rounded-lg border border-line p-5 hover:border-wind">
          <div className="font-medium">Token checker →</div>
          <p className="mt-1 text-sm text-mute">Search a Solana token and see its health score and the reason.</p>
        </Link>
        <Link href="/feed" className="rounded-lg border border-line p-5 hover:border-wind">
          <div className="font-medium">Rug Shield feed →</div>
          <p className="mt-1 text-sm text-mute">Live alerts and recorded rescues.</p>
        </Link>
        <Link href="/verifier" className="rounded-lg border border-line p-5 hover:border-wind">
          <div className="font-medium">Verifier →</div>
          <p className="mt-1 text-sm text-mute">Recompute every decision hash and match it with the chain.</p>
        </Link>
      </section>
    </div>
  );
}
