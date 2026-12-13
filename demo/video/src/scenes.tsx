import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import data from "./data.json";
import { Bubble, Eki, TrustMeBot } from "./mascots";
import { Barcode, Big, BrandRow, C, Candles, EkariaMark, FONT, Kicker, MONO, ReceiptCard, Stage, TokenLogo, Words, makeCandles, ramp, short, useSpring } from "./ui";

type P = { dur: number };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const latest = data.decisions[0]!;

/* ------------------------------------------------------------------ 1 hook: character skit (Eki vs TrustMeBot) */
export function Hook({ dur }: P) {
  const f = useCurrentFrame();
  const botIn = useSpring(0, 12);
  const ekiIn = useSpring(48, 9);
  const strikeAt = 118;
  const strike = ramp(f, strikeAt, 10, Easing.out(Easing.cubic));
  const sweat = ramp(f, strikeAt + 6, 30);
  const botOut = ramp(f, dur - 26, 18, Easing.in(Easing.cubic));
  const pump = Math.abs(Math.sin(f / 5)) * 14;
  return (
    <Stage>
      {/* floor line, Instagram-skit style */}
      <div style={{ position: "absolute", left: 0, right: 0, top: 820, height: 4, background: "#1d1d1d" }} />
      {/* TrustMeBot */}
      <div style={{ position: "absolute", left: 300, top: 470, transform: `translateX(${(1 - botIn) * -700 - botOut * 900}px)` }}>
        <div style={{ position: "absolute", left: 40, top: -250, fontSize: 70, fontWeight: 800, color: C.lime, letterSpacing: "-0.04em", transform: `translateY(${-pump}px)`, opacity: ramp(f, 10, 8) * (1 - strike * 0.7) }}>
          +1,284%
        </div>
        <div style={{ position: "absolute", left: 220, top: -150 }}>
          <div style={{ position: "relative" }}>
            <Bubble text="trust me bro." start={18} side="left" />
            <div style={{ position: "absolute", left: 16, right: 16, top: "50%", height: 12, background: C.lime, transformOrigin: "left", transform: `scaleX(${strike}) rotate(-3deg)` }} />
          </div>
        </div>
        <TrustMeBot size={330} sweat={sweat} />
      </div>
      {/* Eki */}
      <div style={{ position: "absolute", left: 1280, top: 520, transform: `translateY(${(1 - ekiIn) * 500}px) scale(${1 + (1 - ekiIn) * 0.3}, ${1 - (1 - ekiIn) * 0.3})`, transformOrigin: "bottom" }}>
        <div style={{ position: "absolute", right: 160, top: -170 }}>
          <Bubble text="receipts?" start={96} side="right" bg={C.lime} color={C.lime} />
        </div>
        <Eki size={300} look={f < 70 ? 0 : -1} mood={f >= 86 && f < strikeAt + 20 ? "squint" : f >= strikeAt + 20 ? "happy" : "open"} />
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 2 problem: a fake PnL being edited */
export function Problem({ dur }: P) {
  const f = useCurrentFrame();
  const typed = Math.floor(interpolate(f, [40, 70], [0, 4], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const shown = ["+12.4%", "+1", "+12", "+128", "+1,284%"][typed]!;
  const glitch = f > 72 && f < 84 ? Math.sin(f * 3) * 10 : 0;
  const pts = makeCandles(30, 3, (i) => (i < 18 ? 0.2 : 2.2)).map((k) => k.c);
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const path = pts.map((v, i) => `${i === 0 ? "M" : "L"}${(i / (pts.length - 1)) * 700} ${260 - ((v - lo) / (hi - lo)) * 240}`).join(" ");
  const card = useSpring(0);
  return (
    <Stage>
      <div style={{ position: "absolute", left: 140, top: 250, width: 760 }}>
        <Big size={96}>
          <Words text="screenshots can be faked." start={6} gap={4} />
        </Big>
        <Big size={96} style={{ color: C.mute, marginTop: 20 }}>
          <Words text="track records can be edited." start={Math.round(dur * 0.42)} gap={4} />
        </Big>
      </div>
      <div style={{ position: "absolute", right: 140, top: 230, width: 780, transform: `translateY(${(1 - card) * 80}px) rotate(${(1 - card) * 4}deg) translateX(${glitch}px)`, opacity: card }}>
        <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 28, padding: 36, boxShadow: "0 40px 80px -30px #000" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, color: C.mute, fontSize: 22 }}>
            <span>my_bot_pnl_FINAL(2).png</span>
            <span>30d</span>
          </div>
          <div style={{ fontSize: 120, fontWeight: 800, letterSpacing: "-0.05em", color: C.lime, marginTop: 10 }}>
            {shown}
            <span style={{ display: "inline-block", width: 8, height: 100, background: C.paper, marginLeft: 8, opacity: f > 36 && f < 76 && Math.floor(f / 8) % 2 === 0 ? 1 : 0 }} />
          </div>
          <svg width={700} height={270} style={{ marginTop: 10 }}>
            <path d={path} stroke={C.lime} strokeWidth={5} fill="none" strokeDasharray={1400} strokeDashoffset={1400 * (1 - ramp(f, 8, 40))} />
          </svg>
        </div>
        <div style={{ marginTop: 22, fontFamily: MONO, fontSize: 24, color: C.bad, opacity: ramp(f, 76, 10) }}>✎ edited after the fact. nobody can tell.</div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 3 intro: logo reveal */
export function Intro({ dur }: P) {
  const f = useCurrentFrame();
  const s = useSpring(2, 12);
  const seam = ramp(f, 14, 18);
  const word = ramp(f, 16, 18);
  return (
    <Stage style={{ justifyContent: "center", alignItems: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 44 }}>
        <div style={{ transform: `scale(${s}) rotate(${(1 - s) * -90}deg)` }}>
          <EkariaMark size={230} seam={seam} />
        </div>
        <div style={{ overflow: "hidden" }}>
          <div style={{ fontSize: 250, fontWeight: 800, letterSpacing: "-0.07em", transform: `translateX(${(1 - word) * -60}px)`, opacity: word, lineHeight: 1 }}>ekaria</div>
        </div>
      </div>
      <div style={{ position: "absolute", bottom: 250, fontSize: 52, fontWeight: 600, letterSpacing: "-0.03em", textAlign: "center" }}>
        <Words text="the AI trader that" start={Math.round(dur * 0.35)} gap={3} color={C.paper} />
        <Words text="keeps its receipts." start={Math.round(dur * 0.35) + 12} gap={3} color={C.lime} />
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 4 health gate */
export function Gate({ dur }: P) {
  const f = useCurrentFrame();
  const count = interpolate(f, [10, dur * 0.75], [0, data.stats.tokensScored], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const rows = [...data.tokens.slice(0, 6).map((t) => ({ ...t, ok: true })), ...data.rejected.slice(0, 2).map((t) => ({ ...t, ok: false }))];
  return (
    <Stage>
      <div style={{ position: "absolute", left: 130, top: 190, width: 700 }}>
        <Kicker>health gate · every 5 minutes</Kicker>
        <Big size={230} style={{ marginTop: 30, fontVariantNumeric: "tabular-nums" }}>
          {fmt(count)}
        </Big>
        <div style={{ fontSize: 44, fontWeight: 600, marginTop: 18, letterSpacing: "-0.03em" }}>Solana pools scored 0–100</div>
        <div style={{ marginTop: 70, fontSize: 64, fontWeight: 800, letterSpacing: "-0.05em", opacity: ramp(f, dur * 0.45, 14) }}>
          under 75? <span style={{ color: C.lime }}>won&apos;t touch it.</span>
        </div>
        <div style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 18, color: C.mute, fontSize: 24, opacity: ramp(f, 20, 14) }}>
          data by <Img src={staticFile("brand/coingecko-api.svg")} style={{ height: 40 }} />
        </div>
      </div>
      <div style={{ position: "absolute", right: 120, top: 150, width: 880, background: "#101010", border: `1px solid ${C.line}`, borderRadius: 28, overflow: "hidden" }}>
        {rows.map((t, i) => {
          const t0 = 8 + i * Math.max(6, Math.floor((dur * 0.55) / rows.length));
          const a = ramp(f, t0, 12);
          const bar = ramp(f, t0 + 4, 20);
          return (
            <div key={t.mint} style={{ display: "flex", alignItems: "center", gap: 24, padding: "17px 32px", borderBottom: `1px solid #1c1c1c`, opacity: a, transform: `translateX(${(1 - a) * 60}px)` }}>
              <TokenLogo src={t.icon} sym={t.sym} size={58} />
              <div style={{ width: 200, fontSize: 34, fontWeight: 700, textDecoration: t.ok ? "none" : "line-through", color: t.ok ? C.paper : C.mute }}>{t.sym}</div>
              <div style={{ fontFamily: MONO, fontSize: 34, fontWeight: 700, width: 80, color: t.ok ? C.lime : C.bad }}>{Math.round(t.score * bar)}</div>
              <div style={{ flex: 1, height: 10, borderRadius: 10, background: "#262626", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${t.score * bar}%`, background: t.ok ? C.lime : C.bad, borderRadius: 10 }} />
              </div>
              <div style={{ width: 170, textAlign: "right", fontWeight: 700, fontSize: 26, color: t.ok ? C.lime : C.bad }}>{t.ok ? "can trade" : "won't touch"}</div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 5 read → guess → seal → print */
const SERIES = makeCandles(19, 11, (i) => (i < 9 ? 1.4 : i < 16 ? (i % 2 ? -0.6 : 0.6) : 1.1));
export function ReceiptScene({ dur }: P) {
  const f = useCurrentFrame();
  const guessAt = Math.round(dur * 0.22);
  const scanAt = Math.round(dur * 0.42);
  const sealAt = scanAt + 26;
  const printAt = sealAt + 8;
  const scan = ramp(f, scanAt, 26, Easing.inOut(Easing.cubic));
  const feed = ramp(f, printAt, 60, Easing.bezier(0.45, 0.05, 0.25, 1));
  const state = f < guessAt ? "reading the chart" : f < scanAt ? "guessing the next 3…" : f < sealAt ? "sealing on Solana" : "sealed ✓";
  const steps = ["read", "plan", "guess", "seal", "trade"];
  const active = f < guessAt ? 1 : f < scanAt ? 2 : f < sealAt ? 3 : f < printAt + 50 ? 3 : 4;
  const W = 760;
  return (
    <Stage>
      <div style={{ position: "absolute", left: 130, top: 200, width: 760 }}>
        <Kicker>proof layer</Kicker>
        <Big size={120} style={{ marginTop: 30 }}>
          receipt first.
          <br />
          <span style={{ color: C.lime }}>trade second.</span>
        </Big>
        <div style={{ marginTop: 70, display: "flex", gap: 30 }}>
          {steps.map((s, i) => (
            <div key={s} style={{ fontSize: 34, fontWeight: 700, color: i <= active ? (i === active ? C.lime : C.paper) : "#444", borderBottom: `4px solid ${i === active ? C.lime : "transparent"}`, paddingBottom: 8 }}>
              <span style={{ fontFamily: MONO, fontSize: 20, marginRight: 6 }}>0{i + 1}</span>
              {s}
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", right: 150, top: 90, width: 820, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ position: "relative", zIndex: 2, width: 820, background: "linear-gradient(#171717,#101010)", border: `1px solid #2a2a2a`, borderRadius: 30, padding: "28px 30px 54px", boxShadow: "0 40px 60px -30px #000" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: MONO, fontSize: 22, color: C.mute, marginBottom: 20 }}>
            <span>{latest.token} · 5m</span>
            <span style={{ color: f >= guessAt ? C.lime : C.mute }}>{state}</span>
          </div>
          <div style={{ position: "relative" }}>
            <div style={{ position: "absolute", left: (16 / 20) * W - 4, top: -6, width: W - (16 / 20) * W + 4, height: 262, border: `2px dashed rgba(200,255,61,.35)`, background: "rgba(200,255,61,.06)", borderRadius: 10, opacity: ramp(f, guessAt - 6, 10) }}>
              <div style={{ fontFamily: MONO, fontSize: 18, color: C.lime, padding: "6px 10px" }}>ai guess</div>
            </div>
            <Candles candles={SERIES} width={W} height={250} start={2} every={1.4} guessFrom={16} guessStart={guessAt} />
            <div style={{ position: "absolute", top: -10, bottom: -10, width: 6, left: scan * (W - 6), background: C.lime, boxShadow: `0 0 24px ${C.lime}`, opacity: scan > 0 && scan < 1 ? 1 : 0 }} />
          </div>
          <div style={{ position: "absolute", left: 50, right: 50, bottom: 18, height: 14, borderRadius: 20, background: "#000", boxShadow: f >= sealAt && f < sealAt + 20 ? `0 0 30px ${C.lime}` : "inset 0 2px 4px #000" }} />
        </div>
        <div style={{ width: 640, marginTop: -26, overflow: "hidden", height: 760 }}>
          <div style={{ transform: `translateY(${(feed - 1) * 101}%)` }}>
            <ReceiptCard
              width={640}
              title="EKARIA ✦ DECISION RECEIPT"
              sub={`#${String(latest.seq).padStart(4, "0")} · sealed on Solana`}
              rows={[
                ["TOKEN", latest.token],
                ["MODE", latest.mode.toUpperCase()],
                ["HEALTH", `${latest.health}/100`],
                ["LIQUIDITY", `$${fmt(latest.liquidityUsd ?? 0)}`],
                ["BRAIN", `llm · ${latest.model}`],
              ]}
              quote={latest.reason.length > 110 ? `${latest.reason.slice(0, 107)}…` : latest.reason}
              foot={
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 20 }}>
                    <span style={{ color: "#666" }}>HASH</span>
                    <b>{short(latest.hash, 8)}</b>
                  </div>
                  <Barcode seed={latest.seq} width={480} />
                </>
              }
            />
          </div>
        </div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 6 hash chain */
export function Chain({ dur }: P) {
  const f = useCurrentFrame();
  const blocks = [...data.decisions].reverse();
  const breakAt = Math.round(dur * 0.5);
  const broken = f >= breakAt;
  const shake = broken && f < breakAt + 14 ? Math.sin(f * 4) * 12 : 0;
  return (
    <Stage>
      <div style={{ position: "absolute", left: 130, top: 150 }}>
        <Kicker>hash chain on Solana</Kicker>
        <Big size={110} style={{ marginTop: 26 }}>
          <Words text="every receipt points" start={4} gap={3} />
          <br />
          <Words text="to the one before it." start={16} gap={3} color={C.lime} />
        </Big>
      </div>
      <div style={{ position: "absolute", left: 130, right: 130, top: 560, display: "flex", alignItems: "center" }}>
        {blocks.map((b, i) => {
          const a = ramp(f, 14 + i * 10, 14);
          const link = ramp(f, 24 + i * 10, 12);
          const edited = broken && i === 1;
          const after = broken && i > 1;
          return (
            <div key={b.seq} style={{ display: "flex", alignItems: "center", flex: i < blocks.length - 1 ? 1 : "none" }}>
              <div style={{ width: 300, padding: "30px 32px", borderRadius: 26, background: edited ? "#2a0f09" : "#141414", border: `3px solid ${edited || after ? C.bad : i === blocks.length - 1 ? C.lime : "#2c2c2c"}`, opacity: a, transform: `translateY(${(1 - a) * 40}px) translateX(${edited ? shake : 0}px)` }}>
                <div style={{ fontFamily: MONO, fontSize: 24, color: C.mute }}>receipt</div>
                <div style={{ fontSize: 64, fontWeight: 800, letterSpacing: "-0.04em" }}>#{b.seq}</div>
                <div style={{ fontFamily: MONO, fontSize: 22, marginTop: 8, color: edited ? C.bad : C.mute, textDecoration: edited ? "line-through" : "none" }}>{short(b.hash, 5)}</div>
                {edited && <div style={{ fontFamily: MONO, fontSize: 22, color: C.bad, marginTop: 6 }}>edited</div>}
              </div>
              {i < blocks.length - 1 && (
                <div style={{ flex: 1, height: 6, margin: "0 10px", background: broken && i >= 1 ? C.bad : C.lime, opacity: link, transformOrigin: "left", transform: `scaleX(${link})`, position: "relative" }}>
                  {broken && i >= 1 && (
                    <div style={{ position: "absolute", left: "50%", top: -40, transform: "translateX(-50%)", fontSize: 60, fontWeight: 800, color: C.bad }}>✗</div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 130, bottom: 150, fontSize: 52, fontWeight: 700, letterSpacing: "-0.03em", color: C.bad, opacity: ramp(f, breakAt + 10, 12) }}>
        edit one → every link after it breaks.
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 7 tamper lab */
export function Tamper({ dur }: P) {
  const f = useCurrentFrame();
  const t1 = Math.round(dur * 0.18);
  const t2 = Math.round(dur * 0.38);
  const check = Math.round(dur * 0.58);
  const typing = (from: string, to: string, at: number) => (f < at ? from : f < at + 10 ? "" : to);
  const verdict = ramp(f, check + 16, 12);
  const hashTyped = (h: string, at: number) => h.slice(0, Math.floor(interpolate(f, [at, at + 14], [0, h.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })));
  return (
    <Stage>
      <div style={{ position: "absolute", left: 130, top: 170, width: 720 }}>
        <Kicker>tamper lab · try to cheat it</Kicker>
        <Big size={120} style={{ marginTop: 30 }}>
          <Words text="fake a win." start={4} gap={4} />
          <br />
          <Words text="ask Solana." start={Math.round(dur * 0.45)} gap={4} color={C.lime} />
        </Big>
      </div>
      <div style={{ position: "absolute", right: 130, top: 150, width: 900, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 30, padding: 44 }}>
        <div style={{ fontFamily: MONO, color: C.mute, fontSize: 24 }}>receipt #{data.decisions[1]!.seq} · editing in your browser</div>
        {[
          ["health", "42", "95", t1],
          ["outcome", "loss", "win +38%", t2],
        ].map(([k, a, b, at]) => (
          <div key={k as string} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 34, fontSize: 46, fontWeight: 700 }}>
            <span style={{ color: C.mute, fontWeight: 500 }}>{k}</span>
            <span style={{ fontFamily: MONO, padding: "6px 18px", borderRadius: 12, background: f >= (at as number) ? "rgba(255,181,71,.14)" : "transparent", color: f >= (at as number) ? C.warn : C.paper }}>
              {typing(a as string, b as string, at as number)}
              <span style={{ opacity: f >= (at as number) && f < (at as number) + 14 && Math.floor(f / 5) % 2 === 0 ? 1 : 0 }}>|</span>
            </span>
          </div>
        ))}
        <div style={{ borderTop: `2px dashed ${C.line}`, margin: "40px 0 30px" }} />
        <div style={{ fontFamily: MONO, fontSize: 28, lineHeight: 1.7, opacity: ramp(f, check, 8) }}>
          <div>
            <span style={{ color: C.mute }}>your browser&nbsp;&nbsp;</span>
            <span style={{ color: C.bad }}>{hashTyped("9f3ac1e07b…44d2", check)}</span>
          </div>
          <div>
            <span style={{ color: C.mute }}>solana says&nbsp;&nbsp;&nbsp;</span>
            <span style={{ color: C.lime }}>{hashTyped(short(data.decisions[1]!.hash, 5), check + 6)}</span>
          </div>
        </div>
        <div style={{ marginTop: 30, fontSize: 56, fontWeight: 800, color: C.bad, letterSpacing: "-0.03em", opacity: verdict, transform: `scale(${0.9 + verdict * 0.1})`, transformOrigin: "left" }}>✗ hash doesn&apos;t match</div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 8 rug shield */
export function Rug({ dur }: P) {
  const f = useCurrentFrame();
  const r = data.rescue!;
  const trip = Math.round(dur * 0.45);
  const sells = interpolate(f, [8, trip], [46, 84], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const tripped = f >= trip;
  const stamp = useSpring(trip + 8, 10);
  const sym = r.token.split(" / ")[0]!;
  const tok = [...data.tokens, ...data.rejected].find((t) => t.mint === r.mint);
  return (
    <Stage style={{ background: tripped ? `radial-gradient(70% 60% at 70% 40%, rgba(255,91,58,${0.12 * (Math.sin(f / 4) * 0.5 + 0.5)}), ${C.ink})` : C.ink }}>
      <div style={{ position: "absolute", left: 130, top: 190, width: 760 }}>
        <Kicker style={{ color: C.bad }}>rug shield</Kicker>
        <Big size={120} style={{ marginTop: 30 }}>
          <Words text="smells a rug?" start={4} gap={4} />
          <br />
          <Words text="it runs." start={trip} gap={4} color={C.lime} />
        </Big>
        <div style={{ marginTop: 50, fontSize: 32, color: C.mute, lineHeight: 1.5, opacity: ramp(f, 16, 12) }}>
          liquidity −30% in 5 min · health &lt; 40 · sells &gt; 80%
        </div>
      </div>
      <div style={{ position: "absolute", right: 140, top: 210, width: 860, background: C.panel, border: `2px solid ${tripped ? C.bad : C.line}`, borderRadius: 30, padding: 44 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <TokenLogo src={tok?.icon ?? null} sym={sym} size={72} />
          <div style={{ fontSize: 54, fontWeight: 800 }}>{r.token}</div>
          <div style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 26, color: tripped ? C.bad : C.mute }}>{tripped ? "● ALERT" : "watching"}</div>
        </div>
        <div style={{ marginTop: 40, fontSize: 28, color: C.mute, display: "flex", justifyContent: "space-between" }}>
          <span>sell pressure</span>
          <b style={{ color: sells > 80 ? C.bad : C.paper, fontFamily: MONO }}>{Math.round(sells)}%</b>
        </div>
        <div style={{ position: "relative", marginTop: 14, height: 26, borderRadius: 20, background: "#262626", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${sells}%`, background: sells > 80 ? C.bad : C.warn }} />
          <div style={{ position: "absolute", left: "80%", top: 0, bottom: 0, width: 4, background: C.paper }} />
        </div>
        <div style={{ marginTop: 50, display: "flex", alignItems: "center", gap: 30, opacity: ramp(f, trip + 6, 10) }}>
          <div style={{ fontSize: 46, fontWeight: 800 }}>
            {sym} <span style={{ color: C.mute }}>→</span> <span style={{ color: C.lime }}>USDC</span>
          </div>
          <div style={{ marginLeft: "auto", padding: "12px 24px", border: `5px solid ${C.lime}`, color: C.lime, fontWeight: 800, fontSize: 40, borderRadius: 12, transform: `rotate(-6deg) scale(${2 - stamp})`, opacity: stamp }}>SOLD</div>
        </div>
        <div style={{ marginTop: 30, fontFamily: MONO, fontSize: 24, color: C.mute, opacity: ramp(f, trip + 26, 10) }}>rescue recorded on Solana · tx {short(r.txSig, 6)}</div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 9 beat the AI */
const HIST = makeCandles(16, 5);
const REAL = makeCandles(19, 5).slice(16);
export function Beat({ dur }: P) {
  const f = useCurrentFrame();
  const drawAt = Math.round(dur * 0.2);
  const realAt = Math.round(dur * 0.55);
  const scoreAt = realAt + 30;
  const W = 1000;
  const all = [...HIST, ...REAL];
  const lo = Math.min(...all.map((k) => k.l)) - 4;
  const hi = Math.max(...all.map((k) => k.h)) + 6;
  const you = REAL.map((k, i) => ({ o: k.o, c: k.c + (i === 1 ? -4 : 2.5), h: k.h + 3, l: k.l - 1 }));
  const youScore = Math.round(interpolate(f, [scoreAt, scoreAt + 20], [0, 56], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  const aiScore = Math.round(interpolate(f, [scoreAt, scoreAt + 20], [0, 95], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return (
    <Stage>
      <div style={{ position: "absolute", left: 130, top: 140 }}>
        <Kicker>beat the AI</Kicker>
        <Big size={110} style={{ marginTop: 26 }}>
          <Words text="its call is sealed." start={4} gap={3} />{" "}
          <Words text="draw yours." start={drawAt} gap={4} color={C.lime} />
        </Big>
      </div>
      <div style={{ position: "absolute", left: 130, top: 420, width: 1100, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 30, padding: "40px 50px" }}>
        <div style={{ position: "relative", height: 430 }}>
          <Candles candles={HIST} width={W} height={400} start={0} every={1} lo={lo} hi={hi} />
          <div style={{ position: "absolute", inset: 0, opacity: ramp(f, drawAt, 10) }}>
            <Candles candles={[...HIST, ...you]} width={W} height={400} guessFrom={16} guessStart={drawAt} lo={lo} hi={hi} guessColor={C.paper} />
          </div>
          <div style={{ position: "absolute", inset: 0, opacity: ramp(f, realAt, 10) }}>
            <Candles candles={[...HIST, ...REAL]} width={W} height={400} guessFrom={16} guessStart={realAt} lo={lo} hi={hi} guessColor={C.lime} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 40, fontFamily: MONO, fontSize: 24, color: C.mute }}>
          <span>▢ you</span>
          <span style={{ color: C.lime }}>▢ what really happened</span>
        </div>
      </div>
      <div style={{ position: "absolute", right: 130, top: 420, width: 520, display: "grid", gap: 26 }}>
        <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 30, padding: 40, }}>
          <div style={{ fontFamily: MONO, fontSize: 24, color: C.mute }}>agent&apos;s call · sealed #{data.decisions[0]!.seq}</div>
          <div style={{ marginTop: 18, fontSize: 40, fontWeight: 800, filter: f < realAt ? "blur(14px)" : "none", color: C.lime }}>↗ up 3 · range</div>
          <div style={{ marginTop: 10, fontFamily: MONO, fontSize: 22, color: C.mute }}>{f < realAt ? "🔒 locked until the candles close" : "opened ✓"}</div>
        </div>
        <div style={{ display: "flex", gap: 26, opacity: ramp(f, scoreAt, 10) }}>
          {[
            ["you", youScore, C.paper],
            ["agent", aiScore, C.lime],
          ].map(([k, v, c]) => (
            <div key={k as string} style={{ flex: 1, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 30, padding: 34, textAlign: "center" }}>
              <div style={{ fontSize: 110, fontWeight: 800, letterSpacing: "-0.05em", color: c as string }}>{v}</div>
              <div style={{ fontFamily: MONO, fontSize: 24, color: C.mute }}>{k}</div>
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
}

/* ------------------------------------------------------------------ 10 outro */
export function Outro({ dur }: P) {
  const f = useCurrentFrame();
  const end = ramp(f, Math.round(dur * 0.45), 16);
  return (
    <Stage style={{ justifyContent: "center", paddingLeft: 140 }}>
      <div style={{ opacity: 1 - end, transform: `translateY(${-end * 40}px) scale(${1 - end * 0.05})` }}>
        <Big size={200}>
          <Words text="stop trusting." start={6} gap={5} />
          <br />
          <Words text="start checking." start={22} gap={5} color={C.lime} />
        </Big>
      </div>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: end }}>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          <EkariaMark size={170} />
          <div style={{ fontSize: 190, fontWeight: 800, letterSpacing: "-0.07em", fontFamily: FONT }}>ekaria</div>
        </div>
        <div style={{ marginTop: 40, fontFamily: MONO, fontSize: 44, color: C.lime }}>ekaria.vercel.app</div>
        <div style={{ marginTop: 70 }}>
          <BrandRow />
        </div>
      </AbsoluteFill>
    </Stage>
  );
}
