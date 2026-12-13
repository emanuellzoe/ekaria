"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CANDLE_SEC, classifyRegime, computeSignals, FORECAST_LEN, FORECAST_MODEL, forecastNext, similarity, type ForecastCandle } from "@ekaria/shared";
import { CandleDraw, normalizeGuess } from "@/components/CandleDraw";
import { SealedReceipt } from "@/components/SealedReceipt";
import { api, explorer } from "@/lib/api";
import { addToTally, agentRecord, fetchCandles, flatGuess, latestForecast, readTally, type LiveForecast, type PastCall, type Tally } from "@/lib/game";
import type { DecisionRow, HealthRow } from "@/lib/types";
import "./beat.css";

export type Mode = "live" | "practice";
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

/**
 * The whole Beat the AI game, playable wherever it is dropped: the /play page, the landing page, the verifier.
 * With `lazy`, nothing is fetched until the game scrolls into view.
 */
export function BeatTheAI({
  defaultMode = "live",
  showRecord = false,
  lazy = false,
  fallbackToPractice = false,
}: {
  defaultMode?: Mode;
  showRecord?: boolean;
  lazy?: boolean;
  /** On first load only: if no live round is open for drawing, start a practice round instead of a waiting screen. */
  fallbackToPractice?: boolean;
}) {
  const firstLoad = useRef(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(!lazy);
  useEffect(() => {
    if (active || !rootRef.current) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setActive(true), { rootMargin: "300px" });
    io.observe(rootRef.current);
    return () => io.disconnect();
  }, [active]);

  const [mode, setMode] = useState<Mode>(defaultMode);
  const [round, setRound] = useState<Round | null>(null);
  const [guess, setGuess] = useState<ForecastCandle[]>([]);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [partial, setPartial] = useState<ForecastCandle[]>([]);
  const [status, setStatus] = useState<string>("loading…");
  const [tally, setTally] = useState<Tally>({ played: 0, you: 0, agent: 0, ties: 0 });
  const [clock, setClock] = useState(now());
  const lastFetch = useRef(0);
  const lastLook = useRef(0);
  const [record, setRecord] = useState<PastCall[] | null>(null);
  const recordStarted = useRef(false);
  /** Only the latest load may set the round: a slow live load must not land in practice mode, or vice versa. */
  const loadId = useRef(0);

  // The agent's record on its latest calls that have fully played out.
  useEffect(() => {
    // Starts after the round itself has loaded, so the two don't compete for the candle API.
    if (!showRecord || !round || recordStarted.current) return;
    recordStarted.current = true;
    Promise.all([api<DecisionRow[]>("/decisions?limit=40"), api<HealthRow[]>("/health?q=")])
      .then(([rows, health]) => agentRecord(rows, new Map(health.map((h) => [h.mint, h.name]))))
      .then(setRecord)
      .catch(() => setRecord([]));
  }, [round]);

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
    const id = ++loadId.current;
    setStatus("picking a token the agent scored…");
    setRound(null); // never show the previous round while this one loads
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
        if (id !== loadId.current) return;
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
    const id = ++loadId.current;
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
    setRound(null);
    setStatus("reading the agent's latest forecast from Solana…");
    try {
      const f = await latestForecast();
      if (id !== loadId.current) return;
      const first = firstLoad.current;
      firstLoad.current = false;
      if (fallbackToPractice && first && (!f || f.t0 <= now() + 20)) {
        setMode("practice");
        return;
      }
      if (!f) {
        setRound(null);
        setStatus("No live forecast found on Solana right now. The agent posts one every cycle while it runs. Try a practice round meanwhile.");
        return;
      }
      const all = await fetchCandles(f.pool, 60);
      const history = all.filter((k) => k.t < f.t0).slice(-SHOW);
      if (!history.length) throw new Error("no candles for this pool");
      if (id !== loadId.current) return;
      setRound({ name: f.name, pool: f.pool, history, t0: f.t0, agent: f.candles, regime: f.regime, live: f });
      setGuess(flatGuess(history.at(-1)!.c, f.t0));
      setStatus("");
    } catch (e) {
      setStatus(`Couldn't load the live round: ${String(e)}`);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    if (mode === "live") void loadLive();
    else void newPractice();
  }, [active, mode, loadLive, newPractice]);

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

  // Missed the window? Keep looking for the agent's next call and load it as soon as it lands.
  const missed = mode === "live" && !!round?.live && !locked && !result && clock >= round.t0;
  useEffect(() => {
    if (!missed || clock - lastLook.current < 30) return;
    lastLook.current = clock;
    latestForecast()
      .then((f) => {
        if (f && round?.live && f.seq > round.live.seq && f.t0 > now() + 30) void loadLive();
      })
      .catch(() => {});
  }, [missed, clock, round, loadLive]);

  const lock = () => {
    if (!round) return;
    setLocked(true);
    if (mode === "practice") {
      if (round.actual) finish(guess, round.agent, round.actual);
      return;
    }
    if (!round.live) return;
    localStorage.setItem(LIVE_KEY, JSON.stringify({ round, guess }));
  };

  const abandonLive = () => {
    localStorage.removeItem(LIVE_KEY);
    void loadLive();
  };

  const liveOpen = mode === "live" && round && clock < round.t0;
  const canDraw = !!round && !locked && !result && (mode === "practice" || !!liveOpen);
  const winner = result ? (result.you > result.agent ? "you" : result.agent > result.you ? "agent" : "tie") : null;

  const phase: "draw" | "locked" | "forming" | "missed" | "done" | "practice" = result
    ? "done"
    : mode === "practice"
      ? "practice"
      : !round
        ? "draw"
        : locked
          ? clock < round.t0
            ? "locked"
            : "forming"
          : clock < round.t0
            ? "draw"
            : "missed";
  const nextCall = round?.live ? round.live.postedAt + CANDLE_SEC - clock : 0;
  return (
    <div className="play" ref={rootRef}>
      <ol className="how-to" aria-label="How to play">
        <li className={phase === "draw" || phase === "practice" ? "on" : ""}>
          <span>1</span>
          <div>
            <b>draw</b> drag each candle&apos;s close (lime bar) and its high/low (dots) to where you think price goes
          </div>
        </li>
        <li className={phase === "locked" || phase === "forming" ? "on" : ""}>
          <span>2</span>
          <div>
            <b>lock</b> before the timer ends. The agent&apos;s call is already sealed on Solana
          </div>
        </li>
        <li className={phase === "done" ? "on" : ""}>
          <span>3</span>
          <div>
            <b>reveal</b> when the candles close, both calls get a 0–100 score against what really happened
          </div>
        </li>
      </ol>

      <div className="play-bar">
      <div className="mode-switch" role="tablist" aria-label="Game mode">
        <button role="tab" aria-selected={mode === "live"} onClick={() => setMode("live")}>
          <i className="live-dot" aria-hidden="true" /> live round <small>real future candles · ~15 min</small>
        </button>
        <button role="tab" aria-selected={mode === "practice"} onClick={() => setMode("practice")}>
          practice <small>past candles · instant</small>
        </button>
      </div>
        <div className="tally" aria-label="Your record in this browser">
          <div><b>{tally.you}</b><span>you</span></div>
          <div><b>{tally.agent}</b><span>agent</span></div>
          <div><b>{tally.ties}</b><span>ties</span></div>
        </div>
      </div>

      {!active && <p className="play-status">loading the game…</p>}
      {status && active && <p className="play-status">{status}</p>}

      {round && (
        <div className="arena">
          <section className="board">
            <div className="board-top">
              <div>
                <p className="board-token">{round.name}</p>
                <p className="board-meta">
                  5-minute candles · {mode === "practice" ? "a past window, last 3 candles hidden" : `live round #${round.live?.seq}`}
                </p>
              </div>
              <div className="board-clock" aria-live="polite">
                {phase === "draw" && mode === "live" && <span className="pill pill-open">lock within {mmss(round.t0 - clock)}</span>}
                {phase === "locked" && <span className="pill pill-locked">locked ✓ candles start in {mmss(round.t0 - clock)}</span>}
                {phase === "forming" && <span className="pill">candles forming · reveal in {mmss(end + 45 - clock)}</span>}
                {phase === "missed" && <span className="pill pill-missed">this round already started</span>}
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
              <span className="lg-actual">what really happened</span>
            </div>

            {!result && (
              <div className="board-actions">
                {canDraw && (
                  <>
                    <p className="hint">Tip: arrow keys move a focused handle. Shift for bigger steps.</p>
                    <button className="btn btn-lime" onClick={lock}>
                      {mode === "practice" ? "lock it & reveal →" : "lock my guess →"}
                    </button>
                  </>
                )}
                {(phase === "locked" || phase === "forming") && (
                  <p className="hint">
                    Your guess is saved in this browser, so you can leave and come back. The reveal happens on its own.{" "}
                    <button className="link-btn" onClick={abandonLive}>
                      drop this round
                    </button>
                  </p>
                )}
                {phase === "missed" && (
                  <p className="hint">
                    The agent makes a new call every ~5 minutes.{" "}
                    {nextCall > 0 ? `Next one in about ${mmss(nextCall)}.` : "The next one is due any moment."} This page
                    loads it for you as soon as it lands on Solana, or{" "}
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
                    <span>you / 100</span>
                  </div>
                  <div>
                    <b>{result.agent}</b>
                    <span>agent / 100</span>
                  </div>
                </div>
                {round.regime && (
                  <p className="agent-read">
                    How the agent read it · <b>{READ[round.regime] ?? round.regime}</b>
                  </p>
                )}
                <p className="hint">Score per candle: 40 for the right direction (up or down) + 60 for how close the prices land.</p>
                <div className="board-actions">
                  <button className="btn btn-lime" onClick={() => void (mode === "practice" ? newPractice() : loadLive())}>
                    {mode === "practice" ? "next round →" : "next live round →"}
                  </button>
                </div>
              </div>
            )}
          </section>

          <aside className="arena-side">
            {mode === "live" && round.live ? (
              <>
                <p className="side-label">{result ? "the receipt, opened" : "the agent's call, sealed"}</p>
                <SealedReceipt call={round.live} open={!!result} />
                {!result && (
                  <p className="side-note">
                    The call is public on Solana right now. Peek if you want: it can&apos;t be changed, and copying it only
                    gets you a tie.
                  </p>
                )}
              </>
            ) : (
              <div className="practice-card">
                <p className="side-label">practice round</p>
                <p>
                  These candles already happened. The agent&apos;s call is computed right here in your browser with the same
                  brain it trades with. Nothing is written to Solana: it&apos;s training. Switch to <b>live</b> for a call the
                  agent sealed before the future happened.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {showRecord && (
      <section className="record" aria-labelledby="record-title">
        <h2 id="record-title">the agent&apos;s receipts, scored</h2>
        <p className="hint">
          Its latest live calls, each one written to Solana before its candles existed, scored the same way you are. It can&apos;t
          hide the bad ones.
        </p>
        {record === null && <p className="hint">scoring its last calls…</p>}
        {record?.length === 0 && <p className="hint">No finished live calls in this record yet.</p>}
        {!!record?.length && (
          <>
            <p className="record-avg">
              average <b>{Math.round(record.reduce((a, r) => a + r.score, 0) / record.length)}</b>/100 over {record.length} calls
            </p>
            <ul className="record-list">
              {record.map((r) => (
                <li key={r.seq}>
                  <span className="r-seq">#{r.seq}</span>
                  <span className="r-name">{r.name}</span>
                  <span className="r-reg">{r.regime ?? "–"}</span>
                  <span className="r-bar" aria-hidden="true">
                    <i style={{ width: `${r.score}%` }} />
                  </span>
                  <b>{r.score}</b>
                  {r.sig ? (
                    <a href={explorer("tx", r.sig)} target="_blank" rel="noreferrer" aria-label={`Receipt ${r.seq} on Solana`}>
                      receipt ↗
                    </a>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      )}

      <p className="play-fine">
        The agent&apos;s candles come from the same Regime Brain it trades with ({round?.live?.model ?? FORECAST_MODEL}): the regime
        it acted on plus its EMA, MACD, RSI and Bollinger signals. No LLM in this step, so anyone can recompute it. Each live call
        is inside the decision hash committed to Solana and is also published as a memo in the same transaction. Your guesses and
        score stay in this browser. Candle data: CoinGecko on-chain API.
      </p>
    </div>
  );
}
