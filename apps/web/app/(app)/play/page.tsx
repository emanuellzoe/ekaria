"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CANDLE_SEC, classifyRegime, computeSignals, FORECAST_LEN, FORECAST_MODEL, forecastNext, similarity, type ForecastCandle } from "@ekaria/shared";
import { CandleDraw, normalizeGuess } from "@/components/CandleDraw";
import { api, explorer, short } from "@/lib/api";
import { addToTally, fetchCandles, flatGuess, latestForecast, readTally, type LiveForecast, type Tally } from "@/lib/game";
import type { HealthRow } from "@/lib/types";
import "./play.css";

type Mode = "live" | "practice";
type Result = { you: number; agent: number; actual: ForecastCandle[]; agentCandles: ForecastCandle[] };
type Round = {
  name: string;
  pool: string;
  history: ForecastCandle[];
  t0: number;
  /** Practice: everything is known up front. Live: filled from Solana. */
  agent: ForecastCandle[];
  /** How the agent read the market for this call. */
  regime: string | null;
  actual?: ForecastCandle[];
  live?: LiveForecast;
};

const SHOW = 30;
const now = () => Math.floor(Date.now() / 1000);
const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
const LIVE_KEY = "ekaria:live-round";
const READ: Record<string, string> = {
  trend: "trend: it rode the EMA 9/21 + MACD direction",
  range: "range: it expected a drift back to the middle of the Bollinger band (where it runs its grid)",
  danger: "danger: it had halted trading and leaned on a snap-back from the extreme",
};

export default function Play() {
  const [mode, setMode] = useState<Mode>("live");
  const [round, setRound] = useState<Round | null>(null);
  const [guess, setGuess] = useState<ForecastCandle[]>([]);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [partial, setPartial] = useState<ForecastCandle[]>([]);
  const [status, setStatus] = useState<string>("loading…");
  const [tally, setTally] = useState<Tally>({ played: 0, you: 0, agent: 0, ties: 0 });
  const [clock, setClock] = useState(now());
  const lastFetch = useRef(0);

  useEffect(() => {
    setTally(readTally());
    const t = setInterval(() => setClock(now()), 1000);
    return () => clearInterval(t);
  }, []);

  const finish = useCallback((g: ForecastCandle[], agent: ForecastCandle[], actual: ForecastCandle[]) => {
    const r = { you: similarity(g, actual), agent: similarity(agent, actual), actual, agentCandles: agent };
    setResult(r);
    setTally(addToTally(r.you, r.agent));
  }, []);

  // ---------------------------------------------------------------- practice: a past window, instant reveal
  const newPractice = useCallback(async () => {
    setStatus("picking a token the agent scored…");
    setResult(null);
    setLocked(false);
    setPartial([]);
    try {
      const pool = (await api<HealthRow[]>("/health?q=")).filter((h) => h.score >= 60 && h.pool);
      for (let tries = 0; tries < 4 && pool.length; tries++) {
        const pick = pool[Math.floor(Math.random() * pool.length)]!;
        const all = await fetchCandles(pick.pool, 120);
        const closed = all.filter((k) => k.t + CANDLE_SEC <= now());
        if (closed.length < 30) continue;
        const cut = closed.length - FORECAST_LEN;
        const history = closed.slice(0, cut);
        const actual = closed.slice(cut);
        const lastT = history.at(-1)!.t;
        const hv = history.map((k) => ({ ...k, v: 0 }));
        const agent = forecastNext(hv, lastT + CANDLE_SEC - 1);
        const sigs = computeSignals(hv, 0, 0);
        if (!agent || !sigs) continue;
        setRound({ name: pick.name, pool: pick.pool, history: history.slice(-SHOW), t0: lastT + CANDLE_SEC, agent, actual, regime: classifyRegime(sigs) });
        setGuess(flatGuess(history.at(-1)!.c, lastT + CANDLE_SEC));
        setStatus("");
        return;
      }
      setStatus("Couldn't find enough candle data right now. Try again in a moment.");
    } catch (e) {
      setStatus(`Couldn't load a practice round: ${String(e)}`);
    }
  }, []);

  // ---------------------------------------------------------------- live: the agent's latest forecast on Solana
  const loadLive = useCallback(async () => {
    setResult(null);
    setPartial([]);
    // A round the player already locked takes priority over newer forecasts.
    const saved = typeof window !== "undefined" ? localStorage.getItem(LIVE_KEY) : null;
    if (saved) {
      const s = JSON.parse(saved) as { round: Round; guess: ForecastCandle[] };
      setRound(s.round);
      setGuess(s.guess);
      setLocked(true);
      setStatus("");
      return;
    }
    setLocked(false);
    setStatus("reading the agent's latest forecast from Solana…");
    try {
      const f = await latestForecast();
      if (!f) {
        setRound(null);
        setStatus("No live forecast found on Solana right now. The agent posts one every cycle while it runs. Try a practice round meanwhile.");
        return;
      }
      const all = await fetchCandles(f.pool, 60);
      const history = all.filter((k) => k.t < f.t0).slice(-SHOW);
      if (!history.length) throw new Error("no candles for this pool");
      setRound({ name: f.name, pool: f.pool, history, t0: f.t0, agent: f.candles, regime: f.regime, live: f });
      setGuess(flatGuess(history.at(-1)!.c, f.t0));
      setStatus("");
    } catch (e) {
      setStatus(`Couldn't load the live round: ${String(e)}`);
    }
  }, []);

  useEffect(() => {
    if (mode === "live") void loadLive();
    else void newPractice();
  }, [mode, loadLive, newPractice]);

  // Live round progress: show candles as they form, reveal once all three have closed.
  const live = mode === "live" ? round?.live : undefined;
  const end = round ? round.t0 + FORECAST_LEN * CANDLE_SEC : 0;
  useEffect(() => {
    if (!live || !round || result) return;
    if (clock < round.t0 || clock - lastFetch.current < 30) return; // at most one request per 30 s
    lastFetch.current = clock;
    fetchCandles(round.pool, 10)
      .then((all) => {
        const inRound = all.filter((k) => k.t >= round.t0 && k.t < end);
        setPartial(inRound);
        const done = all.filter((k) => k.t >= round.t0 && k.t < end && k.t + CANDLE_SEC <= clock - 45);
        if (done.length === FORECAST_LEN && locked) {
          finish(guess, round.agent, done);
          localStorage.removeItem(LIVE_KEY);
        }
      })
      .catch(() => {});
  }, [clock, live, round, locked, result]);

  const lock = () => {
    if (!round) return;
    setLocked(true);
    if (mode === "practice") return finish(guess, round.agent, round.actual!);
    localStorage.setItem(LIVE_KEY, JSON.stringify({ round, guess }));
  };

  const abandonLive = () => {
    localStorage.removeItem(LIVE_KEY);
    void loadLive();
  };

  const liveOpen = mode === "live" && round && clock < round.t0;
  const liveMissed = mode === "live" && round && !locked && clock >= round.t0;
  const canDraw = !!round && !locked && !result && (mode === "practice" || !!liveOpen);
  const winner = result ? (result.you > result.agent ? "you" : result.agent > result.you ? "agent" : "tie") : null;

  return (
    <div className="play">
      <div className="play-head">
        <div>
          <p className="eyebrow">BEAT THE AGENT</p>
          <h1>
            draw the next 3 candles. <span>beat the ai.</span>
          </h1>
          <p className="play-sub">
            Ekaria predicts the next three 5-minute candles of a Solana token and locks its call on Solana before they form.
            Drag the handles to draw yours. Closest to reality wins.
          </p>
        </div>
        <div className="tally" aria-label="Your record in this browser">
          <div>
            <b>{tally.you}</b>
            <span>you</span>
          </div>
          <div>
            <b>{tally.agent}</b>
            <span>agent</span>
          </div>
          <div>
            <b>{tally.ties}</b>
            <span>ties</span>
          </div>
        </div>
      </div>

      <div className="mode-switch" role="tablist" aria-label="Game mode">
        <button role="tab" aria-selected={mode === "live"} onClick={() => setMode("live")}>
          <i className="live-dot" aria-hidden="true" /> live round
        </button>
        <button role="tab" aria-selected={mode === "practice"} onClick={() => setMode("practice")}>
          practice (past candles)
        </button>
      </div>

      {status && <p className="play-status">{status}</p>}

      {round && (
        <section className="board">
          <div className="board-top">
            <div>
              <p className="board-token">{round.name}</p>
              <p className="board-meta">
                pool {short(round.pool, 5)} · 5-minute candles ·{" "}
                {mode === "practice" ? "past window, last 3 candles hidden" : `round #${round.live?.seq}`}
              </p>
            </div>
            <div className="board-clock">
              {mode === "live" && !result && liveOpen && <span className="pill pill-open">locks in {mmss(round.t0 - clock)}</span>}
              {mode === "live" && !result && locked && clock >= round.t0 && (
                <span className="pill">candles forming · reveal in {mmss(end + 45 - clock)}</span>
              )}
              {mode === "live" && !result && locked && clock < round.t0 && <span className="pill pill-locked">locked · starts in {mmss(round.t0 - clock)}</span>}
              {liveMissed && !result && <span className="pill pill-missed">too late for this one</span>}
            </div>
          </div>

          <CandleDraw
            history={round.history}
            guess={guess}
            onGuess={(g) => setGuess(normalizeGuess(g, round.history.at(-1)!.c))}
            editable={canDraw}
            reveal={result ? { actual: result.actual, agent: result.agentCandles } : null}
            partial={mode === "live" && !result ? partial : undefined}
          />

          <div className="legend" aria-hidden="true">
            <span className="lg-you">you</span>
            <span className="lg-agent">agent</span>
            <span className="lg-actual">what happened</span>
          </div>

          {!result && (
            <div className="board-actions">
              {canDraw && (
                <>
                  <p className="hint">Drag each candle&apos;s close (bar) and wicks (dots). Arrow keys work too.</p>
                  <button className="btn btn-lime" onClick={lock}>
                    {mode === "practice" ? "lock it & reveal →" : "lock my guess →"}
                  </button>
                </>
              )}
              {mode === "live" && locked && (
                <p className="hint">
                  Locked. Your guess is saved in this browser; the agent&apos;s is on Solana. Come back when the clock hits zero.{" "}
                  <button className="link-btn" onClick={abandonLive}>
                    drop this round
                  </button>
                </p>
              )}
              {liveMissed && (
                <p className="hint">
                  This round&apos;s candles already started. A new forecast drops every agent cycle (~5 min).{" "}
                  <button className="link-btn" onClick={() => void loadLive()}>
                    check for a new round
                  </button>{" "}
                  or{" "}
                  <button className="link-btn" onClick={() => setMode("practice")}>
                    practice meanwhile
                  </button>
                  .
                </p>
              )}
            </div>
          )}

          {result && (
            <div className="score">
              <p className={`score-verdict v-${winner}`}>
                {winner === "you" ? "you beat the agent." : winner === "agent" ? "the agent wins this one." : "dead even."}
              </p>
              <div className="score-row">
                <div>
                  <b>{result.you}</b>
                  <span>your similarity</span>
                </div>
                <div>
                  <b>{result.agent}</b>
                  <span>agent similarity</span>
                </div>
              </div>
              {round.regime && (
                <p className="agent-read">
                  How the agent read it · <b>{READ[round.regime] ?? round.regime}</b>
                </p>
              )}
              <p className="hint">
                Similarity 0–100: 40 points per candle for the right direction, 60 for how close open/high/low/close land.
              </p>
              <div className="board-actions">
                {mode === "practice" ? (
                  <button className="btn btn-lime" onClick={() => void newPractice()}>
                    next round →
                  </button>
                ) : (
                  <button className="btn btn-lime" onClick={() => void loadLive()}>
                    next live round →
                  </button>
                )}
              </div>
            </div>
          )}

          {mode === "live" && round.live && (
            <p className="proof-line">
              Agent&apos;s call sealed on Solana at {new Date(round.live.postedAt * 1000).toUTCString()}, before the first
              candle opened.{" "}
              <a href={explorer("tx", round.live.sig)} target="_blank" rel="noreferrer">
                see the transaction ↗
              </a>
            </p>
          )}
        </section>
      )}

      <p className="play-fine">
        The agent&apos;s candles come from the same Regime Brain it trades with ({round?.live?.model ?? FORECAST_MODEL}): the regime
        it acted on plus its EMA, MACD, RSI and Bollinger signals. No LLM in this step, so anyone can recompute it. Live forecasts are part of the committed decision and also published in the same
        transaction. Your guesses and score stay in this browser. Practice rounds replay past candles. Candles: CoinGecko
        on-chain API.
      </p>
    </div>
  );
}
