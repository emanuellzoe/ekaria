"use client";

import { useEffect, useState } from "react";
import type { ForecastCandle } from "@ekaria/shared";
import { Logo } from "@/components/Brand";
import { Barcode } from "@/components/Receipt";
import { explorer, short } from "@/lib/api";
import { readCommitEvent } from "@/lib/chain";
import type { LiveForecast } from "@/lib/game";

const hhmmss = (s: number) => new Date(s * 1000).toISOString().slice(11, 19) + " UTC";
const dur = (s: number) => `${Math.floor(Math.abs(s) / 60)}m ${String(Math.abs(s) % 60).padStart(2, "0")}s`;
const px = (p: number) => (p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toPrecision(4));

/**
 * The agent's call as a receipt. Sealed while the player draws, opened at the reveal with a check that it was
 * written to Solana before the first candle existed.
 */
export function SealedReceipt({ call, open }: { call: LiveForecast; open: boolean }) {
  const [hash, setHash] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    readCommitEvent(call.sig)
      .then((e) => !off && e && !e.failed && setHash(e.hash))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [call.sig]);

  const lead = call.t0 - call.postedAt;
  const row = (k: ForecastCandle, i: number) => (
    <div key={k.t}>
      <dt>CANDLE {i + 1}</dt>
      <dd>{open ? `${k.c >= k.o ? "▲" : "▼"} ${px(k.c)}` : <span className="redact" aria-label="hidden" />}</dd>
    </div>
  );

  return (
    <article className={`receipt receipt-flat sealed${open ? " is-open" : ""}`} aria-label="The agent's sealed call">
      <p className="receipt-title">AGENT&apos;S CALL ✦ RECEIPT #{String(call.seq).padStart(4, "0")}</p>
      <p className="receipt-muted">{call.name}</p>
      <hr />
      <dl className="receipt-lines">
        {call.candles.map(row)}
        <div>
          <dt>READ</dt>
          <dd>{open ? (call.regime ?? "–") : <span className="redact short" aria-label="hidden" />}</dd>
        </div>
      </dl>
      {!open && <p className="seal-stamp">🔒 sealed</p>}
      <hr />
      <dl className="receipt-lines">
        <div>
          <dt className="receipt-chain">
            <Logo name="solana-mark" height={11} decorative />
            SEALED AT
          </dt>
          <dd>{hhmmss(call.postedAt)}</dd>
        </div>
        <div>
          <dt>CANDLE 1 OPENS</dt>
          <dd>{hhmmss(call.t0)}</dd>
        </div>
        <div>
          <dt>HASH</dt>
          <dd>{hash ? short(hash, 6) : "reading…"}</dd>
        </div>
      </dl>
      {open && (
        <p className={`seal-check${lead > 0 ? "" : " bad"}`}>
          {lead > 0
            ? `✓ written to Solana ${dur(lead)} before the first candle opened. It couldn't have seen the answer.`
            : "✗ this call landed after the candles started. Not a fair round."}
        </p>
      )}
      <hr />
      {hash && <Barcode hash={hash} />}
      <p className="receipt-thanks">
        <a href={explorer("tx", call.sig)} target="_blank" rel="noreferrer">
          see it on solana ↗
        </a>
      </p>
    </article>
  );
}
