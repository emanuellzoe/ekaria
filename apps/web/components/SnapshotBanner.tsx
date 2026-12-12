"use client";
import Link from "next/link";
import { usePoll } from "@/lib/usePoll";
import type { Status } from "@/lib/types";

/** Shown only when the data comes from the static snapshot (agent not live). */
export function SnapshotBanner() {
  const { data } = usePoll<Status>("/status", 60_000);
  if (!data?.snapshotAt) return null;
  return (
    <div className="snapshot-banner">
      <span className="snapshot-dot" aria-hidden="true" />
      Snapshot of the agent&apos;s record as of {new Date(data.snapshotAt).toUTCString()}. The agent isn&apos;t streaming live
      here, but every decision can still be checked against Solana on the <Link href="/verifier">Verifier</Link>.
    </div>
  );
}
