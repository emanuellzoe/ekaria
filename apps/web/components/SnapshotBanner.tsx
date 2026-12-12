"use client";
import { usePoll } from "@/lib/usePoll";
import type { Status } from "@/lib/types";

/** Shown only when the data comes from the static snapshot (agent not live). */
export function SnapshotBanner() {
  const { data } = usePoll<Status>("/status", 60_000);
  if (!data?.snapshotAt) return null;
  return (
    <div className="border-b border-line bg-panel px-6 py-2 text-center text-xs text-mute">
      Snapshot of the agent&apos;s record as of {new Date(data.snapshotAt).toUTCString()}. The agent is not running live
      here. Every decision can still be checked against Solana on the{" "}
      <a href="/verifier" className="text-wind">
        Verifier
      </a>
      .
    </div>
  );
}
