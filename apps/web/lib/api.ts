/**
 * Data source:
 * - NEXT_PUBLIC_API_URL set → live agent API; if the agent is unreachable, fall back to the snapshot.
 * - NEXT_PUBLIC_API_URL empty (e.g. on Vercel) → static snapshot /snapshot.json only.
 * The snapshot does not need to be trusted: the Verifier checks every hash against the chain on Solana.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "";

interface Snapshot {
  generatedAt: number;
  status: Record<string, unknown> | null;
  stats: Record<string, unknown>;
  decisions: { seq: number }[];
  health: { mint: string; name: string }[];
  rescues: unknown[];
  equity: unknown[];
}

let snapshotPromise: Promise<Snapshot> | null = null;
const loadSnapshot = () =>
  (snapshotPromise ??= fetch("/snapshot.json", { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error("snapshot not available");
    return r.json() as Promise<Snapshot>;
  }));

/** Answer a GET request from the snapshot, emulating the agent API endpoints. */
async function fromSnapshot<T>(path: string): Promise<T> {
  const snap = await loadSnapshot();
  const url = new URL(path, "http://snapshot");
  const q = url.searchParams;
  const parts = url.pathname.split("/").filter(Boolean);
  const out = (v: unknown) => v as T;

  switch (parts[0]) {
    case "status":
      return out({ ...(snap.status ?? {}), running: false, snapshotAt: snap.generatedAt });
    case "stats":
      return out(snap.stats);
    case "rescues":
      return out(snap.rescues);
    case "equity":
      return out(snap.equity);
    case "decisions": {
      if (parts[1] !== undefined) {
        const row = snap.decisions.find((d) => d.seq === Number(parts[1]));
        if (!row) throw new Error(`404 ${path}`);
        return out(row);
      }
      const limit = Math.min(Number(q.get("limit") ?? 50), 200);
      const before = q.get("before");
      const rows = before === null ? snap.decisions : snap.decisions.filter((d) => d.seq < Number(before));
      return out(rows.slice(0, limit)); // snapshot is already sorted by seq, descending
    }
    case "health": {
      if (parts[1] !== undefined) {
        const row = snap.health.find((h) => h.mint === parts[1]);
        if (!row) throw new Error(`404 ${path}`);
        return out(row);
      }
      const term = (q.get("q") ?? "").toLowerCase();
      return out(snap.health.filter((h) => !term || h.name.toLowerCase().includes(term) || h.mint.toLowerCase().includes(term)).slice(0, Math.min(Math.max(Number(q.get("limit")) || 50, 1), 500)));
    }
  }
  throw new Error(`404 ${path}`);
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const isRead = !init?.method || init.method === "GET";
  if (API_URL) {
    try {
      const res = await fetch(`${API_URL}${path}`, { cache: "no-store", ...init });
      if (!res.ok) throw new Error(`${res.status} ${path}`);
      return (await res.json()) as T;
    } catch (e) {
      if (!isRead) throw e; // operator controls never fall back to the snapshot
    }
  } else if (!isRead) {
    throw new Error("Operator controls need a live agent API (NEXT_PUBLIC_API_URL).");
  }
  return fromSnapshot<T>(path);
}

export const fmtUsd = (n: number) =>
  n >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${n.toPrecision(4)}`;

export const short = (s: string, n = 4) => (s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);

const CLUSTER = process.env.NEXT_PUBLIC_CLUSTER ?? "devnet";
export const explorer = (kind: "tx" | "address", id: string) =>
  `https://explorer.solana.com/${kind}/${id}${CLUSTER === "mainnet" ? "" : `?cluster=${CLUSTER}`}`;
