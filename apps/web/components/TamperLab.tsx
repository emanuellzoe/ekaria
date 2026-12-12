"use client";

import { useEffect, useMemo, useState } from "react";
import { bytesToHex, chainStep, hashBytes, hexToBytes } from "@ekaria/shared";
import type { Decision } from "@ekaria/shared";
import { api, explorer, short } from "@/lib/api";
import { chainConfigured, readCommitEvent } from "@/lib/chain";
import { fetchAll } from "@/lib/decisions";
import type { DecisionRow } from "@/lib/types";
import "./TamperLab.css";

type OrderEdit = "recorded" | "fake-buy" | "none";

type Link = { seq: number; original: string; edited: string };
type Result = {
  originalHash: string;
  editedHash: string;
  /** Chain links from the edited decision onwards (original vs. after the edit). */
  links: Link[];
  /** Hash and chain head that Solana recorded for this decision, if it could be read. */
  onchain: { hash: string; head: string; at: number } | null;
  laterBroken: number;
};

const FAKE_BUY = { side: "buy" as const, sizeUsd: 50, reason: "trend entry, signal score 0.93", strategy: "trend" as const };

const PRESETS: { label: string; apply: (d: Decision) => { score: number; order: OrderEdit; reason: string } }[] = [
  { label: "fake a winning trade", apply: (d) => ({ score: d.inputs?.health.score ?? 0, order: "fake-buy", reason: d.reason }) },
  { label: "pump the health score", apply: (d) => ({ score: 100, order: "recorded", reason: d.reason }) },
  {
    label: "make the AI look smarter",
    apply: (d) => ({ score: d.inputs?.health.score ?? 0, order: "recorded", reason: "Called it perfectly: RSI 31 bounce, 40% pump incoming." }),
  },
];

function applyEdits(d: Decision, score: number, order: OrderEdit, reason: string): Decision {
  const e = structuredClone(d);
  if (e.inputs) e.inputs.health.score = score;
  if (order === "fake-buy") e.order = { ...FAKE_BUY };
  if (order === "none") e.order = null;
  e.reason = reason;
  return e;
}

/**
 * Tamper Lab: edit a recorded decision in the browser and watch the proof break.
 * Nothing is sent anywhere; the edited copy only exists on this page.
 */
export function TamperLab() {
  const [rows, setRows] = useState<DecisionRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [seq, setSeq] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [order, setOrder] = useState<OrderEdit>("recorded");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    // The newest decision tells us how many exist; then load them all for the chain math.
    api<DecisionRow[]>("/decisions?limit=1")
      .then((latest) => (latest[0] ? fetchAll(latest[0].seq + 1) : []))
      .then((all) => {
        setRows(all);
        if (all.length) pick(all, all[Math.max(0, all.length - 3)]!.seq);
      })
      .catch((e) => setLoadError(String(e)));
  }, []);

  const row = useMemo(() => rows?.find((r) => r.seq === seq) ?? null, [rows, seq]);

  function pick(all: DecisionRow[], s: number) {
    const r = all.find((x) => x.seq === s);
    if (!r) return;
    setSeq(s);
    setScore(r.decision.inputs?.health.score ?? 0);
    setOrder("recorded");
    setReason(r.decision.reason);
    setResult(null);
  }

  const run = async () => {
    if (!rows || !row) return;
    setBusy(true);
    try {
      const edited = applyEdits(row.decision, score, order, reason);
      const originalHash = bytesToHex(hashBytes(row.decision));
      const editedHash = bytesToHex(hashBytes(edited));

      // Recompute the chain twice: as recorded, and with the edited decision swapped in.
      let headA = new Uint8Array(32) as Uint8Array;
      let headB = new Uint8Array(32) as Uint8Array;
      const links: Link[] = [];
      for (const r of rows) {
        const hA = hashBytes(r.decision);
        const hB = r.seq === row.seq ? hexToBytes(editedHash) : hA;
        headA = chainStep(headA, r.seq, hA);
        headB = chainStep(headB, r.seq, hB);
        if (r.seq >= row.seq) links.push({ seq: r.seq, original: bytesToHex(headA), edited: bytesToHex(headB) });
      }

      let onchain: Result["onchain"] = null;
      if (chainConfigured() && row.commitSig) {
        const ev = await readCommitEvent(row.commitSig).catch(() => null);
        if (ev && !ev.failed) onchain = { hash: ev.hash, head: ev.head, at: ev.committedAt };
      }
      setResult({ originalHash, editedHash, links, onchain, laterBroken: links.filter((l) => l.original !== l.edited).length - 1 });
    } finally {
      setBusy(false);
    }
  };

  const changed = result && result.originalHash !== result.editedHash;

  return (
    <section className="tamper" aria-labelledby="tamper-title">
      <div className="tamper-head">
        <p className="tamper-kicker">tamper lab</p>
        <h2 id="tamper-title">
          go on, <i>try to cheat.</i>
        </h2>
        <p>
          Pick any recorded decision and rewrite history: fake a winning trade, pump a health score, or put smarter words
          in the AI&apos;s mouth. Your edit never leaves this browser. Then ask Solana if it agrees.
        </p>
      </div>

      {loadError && <p className="tamper-note">Could not load decisions: {loadError}</p>}
      {!rows && !loadError && <p className="tamper-note">loading the ledger…</p>}

      {row && rows && (
        <div className="tamper-grid">
          <div className="tamper-form">
            <label>
              <span>decision</span>
              <select value={seq ?? ""} onChange={(e) => pick(rows, Number(e.target.value))}>
                {[...rows].reverse().map((r) => (
                  <option key={r.seq} value={r.seq}>
                    #{r.seq} · {r.decision.mode} · {new Date(r.decision.timestamp).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>

            <div className="tamper-presets" role="group" aria-label="Quick edits">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    const v = p.apply(row.decision);
                    setScore(v.score);
                    setOrder(v.order);
                    setReason(v.reason);
                    setResult(null);
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <label>
              <span>health score (recorded: {row.decision.inputs?.health.score ?? "–"})</span>
              <input type="number" min={0} max={100} value={score} onChange={(e) => (setScore(Number(e.target.value)), setResult(null))} />
            </label>
            <label>
              <span>order (recorded: {row.decision.order ? `${row.decision.order.side} $${row.decision.order.sizeUsd.toFixed(2)}` : "none"})</span>
              <select value={order} onChange={(e) => (setOrder(e.target.value as OrderEdit), setResult(null))}>
                <option value="recorded">keep as recorded</option>
                <option value="fake-buy">fake: buy $50, &ldquo;trend entry&rdquo;</option>
                <option value="none">erase the order</option>
              </select>
            </label>
            <label>
              <span>the AI&apos;s reason</span>
              <textarea rows={4} value={reason} onChange={(e) => (setReason(e.target.value), setResult(null))} />
            </label>

            <button type="button" className="tamper-run" onClick={run} disabled={busy}>
              {busy ? "asking solana…" : "check against solana →"}
            </button>
          </div>

          <div className="tamper-result" aria-live="polite">
            {!result && (
              <div className="tamper-idle">
                <p className="tamper-big">?</p>
                <p>Make an edit (or don&apos;t), then run the check.</p>
              </div>
            )}
            {result && (
              <>
                <p className={changed ? "verdict verdict-bad" : "verdict verdict-ok"}>
                  {changed ? "tampering detected." : "untouched. still matches."}
                </p>
                <dl className="tamper-hashes">
                  <div>
                    <dt>recorded decision hash</dt>
                    <dd>{short(result.originalHash, 10)}</dd>
                  </div>
                  <div className={changed ? "bad" : ""}>
                    <dt>your version&apos;s hash</dt>
                    <dd>{short(result.editedHash, 10)}</dd>
                  </div>
                  <div>
                    <dt>what solana recorded</dt>
                    <dd>
                      {result.onchain ? (
                        <>
                          {short(result.onchain.hash, 10)}{" "}
                          {row.commitSig && (
                            <a href={explorer("tx", row.commitSig)} target="_blank" rel="noreferrer">
                              tx ↗
                            </a>
                          )}
                        </>
                      ) : (
                        "could not read the chain right now"
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="tamper-explain">
                  {changed
                    ? result.onchain
                      ? `Solana locked in ${short(result.onchain.hash, 6)} for decision #${row.seq} on ${new Date(result.onchain.at * 1000).toUTCString()}, before the agent acted. Your version hashes to ${short(result.editedHash, 6)}, so it can't be passed off as the original.${result.laterBroken > 0 ? ` And because every receipt is chained, ${result.laterBroken} later link${result.laterBroken === 1 ? "" : "s"} break${result.laterBroken === 1 ? "s" : ""} too.` : ""}`
                      : `Your version hashes to ${short(result.editedHash, 6)} instead of ${short(result.originalHash, 6)}, so it no longer matches the receipt committed to Solana.`
                    : "No edit, no difference: the recomputed hash is exactly what was committed before the agent acted."}
                </p>
                <ol className="tamper-chain" aria-label="Hash chain from this decision onwards">
                  {result.links.slice(0, 6).map((l) => (
                    <li key={l.seq} className={l.original !== l.edited ? "broken" : ""}>
                      <span>#{l.seq}</span>
                      <code>{short(l.edited, 6)}</code>
                      <em>{l.original !== l.edited ? "✗ broken" : "✓ ok"}</em>
                    </li>
                  ))}
                  {result.links.length > 6 && <li className="more">+{result.links.length - 6} more</li>}
                </ol>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
