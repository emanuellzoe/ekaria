"use client";
import { Fragment, useEffect, useState } from "react";
import { bytesToHex, chainHead, hashBytes, hashHex } from "@ekaria/shared";
import { explorer, short } from "@/lib/api";
import { fetchAll } from "@/lib/decisions";
import { TamperLab } from "@/components/TamperLab";
import { BeatTheAI } from "@/components/BeatTheAI";
import { PageIntro } from "@/components/Story";
import { usePoll } from "@/lib/usePoll";
import { chainConfigured, isRateLimit, readAgentOnchain, readCommitEvent } from "@/lib/chain";
import type { DecisionRow } from "@/lib/types";

type Tab = "check" | "tamper" | "play";
const TABS: { key: Tab; verb: string; title: string; sub: string }[] = [
  { key: "check", verb: "check", title: "re-check every receipt", sub: "your browser vs. Solana" },
  { key: "tamper", verb: "break", title: "try to fake one", sub: "the Tamper Lab" },
  { key: "play", verb: "beat", title: "beat its predictions", sub: "the candle game" },
];
const tabFromHash = (h: string): Tab => (/^#(tamper|tamper-title)$/.test(h) ? "tamper" : h === "#play" ? "play" : "check");

type Check = { state: "idle" | "checking" | "match" | "chained" | "mismatch" | "missing" | "busy" | "error"; detail?: string };
type ChainCheck = { state: "idle" | "checking" | "match" | "mismatch" | "error"; detail: string };

export default function Verifier() {
  const { data, error } = usePoll<DecisionRow[]>("/decisions?limit=100", 15_000);
  const [checks, setChecks] = useState<Record<number, Check>>({});
  const [chain, setChain] = useState<ChainCheck>({ state: "idle", detail: "" });

  const set = (seq: number, c: Check) => setChecks((x) => ({ ...x, [seq]: c }));

  /** One decision: recompute its hash in the browser, then match it with the event in its commit transaction. */
  const verify = async (row: DecisionRow) => {
    set(row.seq, { state: "checking" });
    const local = hashHex(row.decision);
    if (local !== row.hash) return set(row.seq, { state: "mismatch", detail: "JSON does not hash to the stored hash" });
    if (!chainConfigured()) return set(row.seq, { state: "error", detail: "program id / authority not configured" });
    if (!row.commitSig) return set(row.seq, { state: "missing", detail: "no commit transaction recorded" });
    try {
      const ev = await readCommitEvent(row.commitSig);
      if (!ev) return set(row.seq, { state: "missing", detail: "commit event not found in transaction" });
      if (ev.failed) return set(row.seq, { state: "mismatch", detail: "commit transaction failed" });
      if (ev.seq !== row.seq) return set(row.seq, { state: "mismatch", detail: `event seq ${ev.seq} ≠ ${row.seq}` });
      if (ev.hash !== local) return set(row.seq, { state: "mismatch", detail: `chain ${short(ev.hash, 6)} ≠ local ${short(local, 6)}` });
      const late = ev.committedAt * 1000 > row.decision.timestamp + 120_000;
      set(row.seq, { state: "match", detail: `committed ${new Date(ev.committedAt * 1000).toLocaleString()}${late ? " · commit time looks late" : ""}` });
    } catch (e) {
      set(
        row.seq,
        isRateLimit(e)
          ? { state: "busy", detail: "The free Solana devnet RPC is rate-limiting this browser. Nothing is wrong with the receipt: click to try again." }
          : { state: "error", detail: String(e) },
      );
    }
  };

  /** Full history: recompute the hash chain from all decisions and match it with Agent.head on-chain. */
  const verifyChain = async (): Promise<number | null> => {
    if (!chainConfigured()) {
      setChain({ state: "error", detail: "program id / authority not configured" });
      return null;
    }
    setChain({ state: "checking", detail: "reading agent account…" });
    try {
      const agent = await readAgentOnchain();
      if (!agent) {
        setChain({ state: "error", detail: "agent account not found" });
        return null;
      }
      const rows = await fetchAll(agent.commitCount);
      const gap = rows.findIndex((r, i) => r.seq !== i);
      if (rows.length === 0 || gap !== -1) {
        setChain({ state: "mismatch", detail: `missing decisions${gap !== -1 ? ` (gap at #${gap})` : ""}` });
        return null;
      }
      const head = bytesToHex(chainHead(rows.map((r) => hashBytes(r.decision))));

      if (rows.length === agent.commitCount) {
        setChain(
          head === agent.head
            ? { state: "match", detail: `all ${agent.commitCount} decisions match the on-chain head ${short(head, 6)}. None deleted, edited or reordered.` }
            : { state: "mismatch", detail: `recomputed head ${short(head, 6)} ≠ on-chain ${short(agent.head, 6)}` },
        );
        return head === agent.head ? rows.length - 1 : null;
      }
      // This data (e.g. a snapshot) stops before the current chain tip: match against the head
      // recorded on-chain in the commit event of its last decision.
      const last = rows[rows.length - 1]!;
      const ev = last.commitSig ? await readCommitEvent(last.commitSig) : null;
      if (!ev || ev.failed) {
        setChain({ state: "error", detail: `could not read the commit event of #${last.seq}` });
        return null;
      }
      setChain(
        ev.head === head
          ? {
              state: "match",
              detail: `decisions #0–#${last.seq} match the on-chain head ${short(head, 6)} recorded at #${last.seq}. None deleted, edited or reordered. The chain has since grown to ${agent.commitCount} decisions.`,
            }
          : { state: "mismatch", detail: `recomputed head ${short(head, 6)} ≠ on-chain head at #${last.seq} ${short(ev.head, 6)}` },
      );
      return ev.head === head ? last.seq : null;
    } catch (e) {
      setChain(
        isRateLimit(e)
          ? { state: "error", detail: "The free Solana devnet RPC is rate-limiting this browser. Wait a few seconds and press Verify all again." }
          : { state: "error", detail: String(e) },
      );
      return null;
    }
  };

  const verifyAll = async () => {
    const proven = await verifyChain();
    if (proven === null) return;
    // The head on Solana is built from every committed hash in order, so matching it proves each decision up to
    // `proven` at once: no need to fetch ~100 transactions from a rate-limited public RPC.
    setChecks((x) => {
      const next = { ...x };
      for (const r of data ?? [])
        if (r.seq <= proven && next[r.seq]?.state !== "match")
          next[r.seq] = { state: "chained", detail: "Proven by the hash-chain head on Solana. Click to also check this decision's own commit transaction." };
      return next;
    });
  };

  const badge = (c: Check | undefined, row: DecisionRow) => {
    if (!c || c.state === "idle") return null;
    const cls = { chained: "text-wind", checking: "text-mute", match: "text-wind", mismatch: "text-bad", missing: "text-warn", busy: "text-mute", error: "text-warn", idle: "" }[c.state];
    const label = { chained: "✓ in chain", checking: "checking…", match: "✓ match", mismatch: "✗ mismatch", missing: "not on-chain", busy: "rpc busy ↻", error: "couldn't read ↻", idle: "" }[c.state];
    if (c.state === "busy" || c.state === "error" || c.state === "chained")
      return (
        <button onClick={() => verify(row)} className={`text-xs ${cls} hover:text-wind`} title={c.detail}>
          {label}
        </button>
      );
    return (
      <span className={`text-xs ${cls}`} title={c.detail}>
        {label}
      </span>
    );
  };

  const [tab, setTabState] = useState<Tab>("check");
  useEffect(() => {
    const fromHash = () => setTabState(tabFromHash(location.hash));
    fromHash();
    const late = setTimeout(fromHash, 50); // client navigation may set the hash just after mount
    window.addEventListener("hashchange", fromHash);
    return () => {
      clearTimeout(late);
      window.removeEventListener("hashchange", fromHash);
    };
  }, []);
  const setTab = (t: Tab) => {
    setTabState(t);
    history.replaceState(null, "", t === "check" ? location.pathname : `#${t}`);
  };

  return (
    <div className="space-y-6">
      <PageIntro
        step="prove"
        title={<>don&apos;t trust it. <i>check it.</i></>}
        why={<>Any bot can post a great track record. This page lets you prove Ekaria&apos;s is real, right in your browser, against Solana. Pick one of three ways below: each takes about a minute.</>}
      />
      <div className="prove-tabs" role="tablist" aria-label="Three ways to check the agent">
        {TABS.map((t, i) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} aria-controls={`panel-${t.key}`} onClick={() => setTab(t.key)}>
            <span className="pt-n">{i + 1}</span>
            <span className="pt-verb">{t.verb}</span>
            <b>{t.title}</b>
            <small>{t.sub}</small>
          </button>
        ))}
      </div>

      <div id="panel-check" role="tabpanel" hidden={tab !== "check"} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <button onClick={verifyAll} className="proof-button">
          Verify all
        </button>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mt-1 max-w-2xl text-sm text-mute">
            <b className="text-paper">How the check works:</b>{" "}
            Each decision (the CoinGecko data it used, the health factors, indicator values and the planned order) is hashed
            and committed to Solana before the agent trades. This page recomputes the hash in your browser and reads the
            commit transaction on Solana. &quot;Verify all&quot; also folds every decision into a hash chain and compares it with the
            agent&apos;s on-chain head, so a deleted, edited or reordered decision is caught. No login, no trust in the operator.
            Paper fills are labelled.
          </p>
        </div>
      </div>
      {chain.state !== "idle" && (
        <p
          className={`rounded-lg border border-line px-4 py-3 text-sm ${
            { checking: "text-mute", match: "text-wind", mismatch: "text-bad", error: "text-warn", idle: "" }[chain.state]
          }`}
        >
          {chain.state === "match" ? "✓ Chain intact: " : chain.state === "mismatch" ? "✗ Chain broken: " : ""}
          {chain.detail}
        </p>
      )}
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
              <Fragment key={r.seq}>
              <tr className="border-t border-line align-top">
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
                  {badge(checks[r.seq], r) ?? (
                    <button onClick={() => verify(r)} className="text-xs text-mute hover:text-wind">
                      verify
                    </button>
                  )}
                </td>
              </tr>
              <tr>
                <td colSpan={8} className="px-3 pb-3">
                  <details className="text-xs text-mute">
                    <summary className="cursor-pointer hover:text-wind">
                      inputs · score {r.decision.inputs?.health.score ?? "–"} · liq $
                      {Math.round(r.decision.inputs?.pool.liquidityUsd ?? 0).toLocaleString("en-US")} · {r.decision.router}
                      {r.decision.order ? ` · order: ${r.decision.order.side} (${r.decision.order.reason})` : " · no order"}
                    </summary>
                    <p className="mt-2 text-white/80">{r.decision.reason}</p>
                    <pre className="mt-2 max-h-72 overflow-auto rounded bg-panel p-3 font-mono text-[11px]">{JSON.stringify(r.decision, null, 2)}</pre>
                  </details>
                </td>
              </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      </div>

      <div id="panel-tamper" role="tabpanel" hidden={tab !== "tamper"}>
        <TamperLab />
      </div>

      <div id="panel-play" role="tabpanel" hidden={tab !== "play"}>
      <section className="tamper beat-embed" aria-labelledby="beat-title">
        <div className="tamper-head">
          <p className="tamper-kicker">beat the ai</p>
          <h2 id="beat-title">
            race its <i>sealed</i> predictions.
          </h2>
          <p>
            The agent predicts the next 3 five-minute candles and writes the call on Solana before they happen. Draw yours
            right here, lock it, and see who lands closer. Its call can&apos;t change once the candles show up: that&apos;s
            the receipt at work.
          </p>
        </div>
        <BeatTheAI lazy showRecord />
      </section>
      </div>
    </div>
  );
}
