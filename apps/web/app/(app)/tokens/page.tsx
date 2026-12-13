"use client";
import { useEffect, useMemo, useState } from "react";
import { api, short } from "@/lib/api";
import type { HealthRow } from "@/lib/types";
import { CoinGeckoCredit } from "@/components/Brand";
import { PageIntro } from "@/components/Story";
import { TokenIcon } from "@/components/TokenIcon";
import { useTokenIcons } from "@/lib/useTokenIcons";

const FACTOR_LABEL: Record<string, string> = {
  liquidity: "Liquidity",
  volumeRatio: "Volume / liquidity",
  age: "Pool age",
  volatility: "Volatility",
  flow: "Buy / sell flow",
};
const tone = (s: number) => (s >= 75 ? "ok" : s >= 60 ? "meh" : "bad");
const FILTERS = [
  ["all", "all"],
  ["safe", "tradeable (75+)"],
  ["skip", "skipped"],
] as const;
type Filter = (typeof FILTERS)[number][0];
const PAGE = 25;

export default function Tokens() {
  const icons = useTokenIcons();
  const [all, setAll] = useState<HealthRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api<HealthRow[]>("/health?q=&limit=500")
      .then((r) => setAll(r.filter((h) => h.name)))
      .catch((x) => setErr(String(x)));
  }, []);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (all ?? []).filter(
      (h) =>
        (filter === "all" || (filter === "safe" ? h.score >= 75 : h.score < 75)) &&
        (!term || h.name.toLowerCase().includes(term) || h.mint.toLowerCase().includes(term)),
    );
  }, [all, q, filter]);

  // A pasted mint the table doesn't hold: ask the API directly.
  useEffect(() => {
    const term = q.trim();
    if (!all || rows.length || term.length < 32) return;
    api<HealthRow[]>(`/health?q=${encodeURIComponent(term)}`)
      .then((r) => r.length && setAll((a) => [...r, ...(a ?? [])]))
      .catch(() => {});
  }, [q, rows.length, all]);

  return (
    <div className="space-y-6">
      <PageIntro
        step="pick"
        title={<>is this token <i>safe?</i></>}
        why={<>Every pool gets a 0–100 health score from CoinGecko data. Under 75? The agent won&apos;t touch it.</>}
      >
        <CoinGeckoCredit height={20} />
      </PageIntro>

      <div className="tok-tools">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setShown(PAGE);
          }}
          placeholder="Filter by name, symbol or paste a mint address"
          aria-label="Filter tokens"
        />
        <div className="tok-filters" role="tablist">
          {FILTERS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={filter === k} onClick={() => (setFilter(k), setShown(PAGE))}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {err && <p className="text-sm text-bad">{err}</p>}
      {all && (
        <p className="tok-count">
          {rows.length} of {all.length} top-scored pools{q && <> matching “{q}”</>}
        </p>
      )}

      <div className="tok-table" role="table">
        <div className="tok-row tok-head" role="row">
          <span>#</span>
          <span>token</span>
          <span>health</span>
          <span className="hide-sm">weakest spot</span>
          <span className="hide-sm">mint</span>
          <span>agent</span>
        </div>
        {!all && !err && <p className="tok-empty">loading tokens…</p>}
        {all && rows.length === 0 && <p className="tok-empty">Nothing here yet. The agent scores trending, new and top Solana pools every cycle.</p>}
        {rows.slice(0, shown).map((r, i) => {
          const [sym, quote] = r.name.split(" / ");
          const weak = r.reason.split("Weakest factor:")[1]?.trim().replace(/\.$/, "") ?? "—";
          const isOpen = open === r.pool;
          const f = isOpen ? (JSON.parse(r.factors_json) as Record<string, number>) : null;
          return (
            <div key={r.pool} className={`tok-item ${isOpen ? "open" : ""}`}>
              <button className="tok-row" role="row" onClick={() => setOpen(isOpen ? null : r.pool)} aria-expanded={isOpen}>
                <span className="tok-n">{i + 1}</span>
                <span className="tok-name">
                  <TokenIcon src={icons[r.mint]} name={sym ?? r.name} />
                  <b>{sym}</b>
                  <small>/ {quote}</small>
                </span>
                <span className={`tok-score ${tone(r.score)}`}>
                  <b>{r.score}</b>
                  <i>
                    <i style={{ width: `${r.score}%` }} />
                  </i>
                </span>
                <span className="tok-weak hide-sm">{weak}</span>
                <span className="tok-mint hide-sm">{short(r.mint, 4)}</span>
                <span className={`tok-verdict ${r.score >= 75 ? "ok" : "bad"}`}>{r.score >= 75 ? "can trade" : "won't touch"}</span>
              </button>
              {f && (
                <div className="tok-detail">
                  <p>{r.reason}</p>
                  <div className="tok-factors">
                    {Object.entries(f).map(([k, v]) => (
                      <div key={k}>
                        <span>
                          {FACTOR_LABEL[k] ?? k} <b>{Math.round(v * 100)}</b>
                        </span>
                        <i>
                          <i style={{ width: `${Math.round(v * 100)}%` }} />
                        </i>
                      </div>
                    ))}
                  </div>
                  <div className="tok-links">
                    <a href={`https://solscan.io/token/${r.mint}`} target="_blank" rel="noreferrer">
                      token on Solscan ↗
                    </a>
                    <a href={`https://www.geckoterminal.com/solana/pools/${r.pool}`} target="_blank" rel="noreferrer">
                      pool chart ↗
                    </a>
                    <button onClick={() => navigator.clipboard?.writeText(r.mint)}>copy mint</button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {rows.length > shown && (
        <button className="tok-more" onClick={() => setShown((n) => n + PAGE * 2)}>
          show more ({rows.length - shown} left)
        </button>
      )}
    </div>
  );
}
