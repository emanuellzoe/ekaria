import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Freeze, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import clips from "../public/try/clips.json";
import data from "./data.json";
import { C, EkariaMark, FONT, MONO, TokenLogo, makeCandles, ramp, short } from "./ui";

/* Cinematic kinetic-type scenes: blurred orbs, words that resolve out of blur, light/dark cuts,
   slot-machine words, stacked type, grid layouts and floating 3D product cards. */

type P = { dur: number; at: (word: string, fallback: number) => number };
const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const ease = Easing.bezier(0.16, 1, 0.3, 1);

/* ------------------------------------------------------------------ building blocks */

/** Slow-drifting blurred light orbs. `light` = pale scene. */
export function Orbs({ light = false, tint = C.lime, alt = "#2f6b12", intensity = 1 }: { light?: boolean; tint?: string; alt?: string; intensity?: number }) {
  const f = useCurrentFrame();
  const a = (s: number, r: number) => Math.sin(f / s) * r;
  const orb = (x: number, y: number, size: number, color: string, op: number): CSSProperties => ({
    position: "absolute",
    left: x - size / 2,
    top: y - size / 2,
    width: size,
    height: size,
    borderRadius: "50%",
    background: color,
    filter: `blur(${size * 0.22}px)`,
    opacity: op * intensity,
  });
  return (
    <AbsoluteFill style={{ background: light ? "linear-gradient(135deg,#f6f7f1,#eef6dc)" : C.ink, overflow: "hidden" }}>
      <div style={orb(1500 + a(60, 120), 780 + a(45, 80), 900, light ? "#d9f59a" : alt, light ? 0.9 : 0.55)} />
      <div style={orb(380 + a(50, 140), 260 + a(70, 90), 760, light ? "#ffffff" : tint, light ? 1 : 0.22)} />
      <div style={orb(1100 + a(80, 200), 120 + a(55, 60), 520, light ? "#c8ff3d" : "#103d08", light ? 0.35 : 0.8)} />
      {/* ring, like a lens flare in the references */}
      {!light && <div style={{ position: "absolute", left: 1180 + a(90, 60), top: 380 + a(70, 40), width: 640, height: 640, borderRadius: "50%", border: `2px solid rgba(200,255,61,${0.12 * intensity})`, filter: "blur(1px)" }} />}
      <AbsoluteFill style={{ background: light ? "transparent" : "radial-gradient(120% 90% at 50% 50%, transparent 50%, rgba(0,0,0,.7))" }} />
    </AbsoluteFill>
  );
}

/** Scene shell: slow push-in, blur in/out at the edges. */
export function Shot({ dur, light, children, push = 0.05, orbs = {} }: { dur: number; light?: boolean; children: ReactNode; push?: number; orbs?: Parameters<typeof Orbs>[0] }) {
  const f = useCurrentFrame();
  const inn = ramp(f, 0, 10);
  const out = ramp(f, dur - 9, 9, Easing.in(Easing.cubic));
  const z = 1 + push * (f / dur);
  return (
    <AbsoluteFill style={{ fontFamily: FONT, color: light ? C.ink : C.paper }}>
      <Orbs light={light} {...orbs} />
      <AbsoluteFill style={{ transform: `scale(${z})`, filter: `blur(${(1 - inn) * 14 + out * 18}px)`, opacity: inn * (1 - out) }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
}

/** Words that resolve out of blur, one after another. Wrap a word in *stars* to light it lime. */
export function Blur({ text, start = 0, gap = 4, size = 72, weight = 500, color, accent = C.lime, style, stagger = 0 }: { text: string; start?: number; gap?: number; size?: number; weight?: number; color?: string; accent?: string; style?: CSSProperties; stagger?: number }) {
  const f = useCurrentFrame();
  return (
    <div style={{ fontSize: size, fontWeight: weight, letterSpacing: "-0.04em", lineHeight: 1.05, color, ...style }}>
      {text.split(" ").map((raw, i) => {
        const lit = /^\*.*\*[.,?!]?$/.test(raw);
        const w = raw.replace(/\*/g, "");
        const t = ramp(f, start + i * gap, 16, ease);
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              marginRight: size * 0.24,
              opacity: t,
              filter: `blur(${(1 - t) * 18}px)`,
              transform: `translateY(${(1 - t) * size * 0.35 + (stagger ? Math.sin(i * 1.7) * stagger : 0)}px)`,
              color: lit ? accent : undefined,
              fontWeight: lit ? Math.min(weight + 300, 800) : weight,
            }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
}

const Center = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", textAlign: "center", ...style }}>{children}</AbsoluteFill>
);

/** The Ekaria spark, spinning and glowing (recurring motif, like the flower in the reference). */
function Spark({ size = 90, spin = 1, glow = true, style }: { size?: number; spin?: number; glow?: boolean; style?: CSSProperties }) {
  const f = useCurrentFrame();
  return (
    <div style={{ width: size, height: size, transform: `rotate(${f * spin * 1.6}deg)`, filter: glow ? `drop-shadow(0 0 ${size * 0.25}px rgba(200,255,61,.8))` : undefined, ...style }}>
      <EkariaMark size={size} />
    </div>
  );
}

/** Mouse cursor that glides to a point and clicks. */
function Cursor({ from, to, start, dur = 24, clickAt }: { from: [number, number]; to: [number, number]; start: number; dur?: number; clickAt?: number }) {
  const f = useCurrentFrame();
  const t = ramp(f, start, dur, ease);
  const x = interpolate(t, [0, 1], [from[0], to[0]]);
  const y = interpolate(t, [0, 1], [from[1], to[1]]);
  const click = clickAt !== undefined ? Math.max(0, 1 - Math.abs(f - clickAt) / 5) : 0;
  return (
    <svg width={44} height={52} viewBox="0 0 22 26" style={{ position: "absolute", left: x, top: y, transform: `scale(${1 - click * 0.18})`, filter: "drop-shadow(0 6px 10px rgba(0,0,0,.5))", opacity: ramp(f, start - 4, 6) }}>
      <path d="M1 1 L1 20 L6 15 L9.5 23 L13 21.5 L9.5 14 L16 14 Z" fill="#fff" stroke="#111" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** A floating product screenshot with depth. */
function Card({ src, w = 1100, rx = 0, ry = 0, rz = 0, x = 0, y = 0, delay = 0, shadow = true }: { src: string; w?: number; rx?: number; ry?: number; rz?: number; x?: number; y?: number; delay?: number; shadow?: boolean }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - delay, fps, config: { damping: 18, mass: 0.9 } });
  const float = Math.sin((f + delay * 3) / 22) * 10;
  return (
    <div style={{ position: "absolute", left: "50%", top: "50%", width: w, transform: `translate(-50%,-50%) translate(${x}px, ${y + float + (1 - s) * 160}px) perspective(2200px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${0.9 + s * 0.1})`, opacity: s }}>
      <div style={{ borderRadius: 22, overflow: "hidden", border: "1px solid rgba(255,255,255,.12)", boxShadow: shadow ? "0 60px 120px -30px rgba(0,0,0,.85), 0 0 0 1px rgba(200,255,61,.06)" : undefined, background: "#0a0a0a" }}>
        <div style={{ height: 34, display: "flex", alignItems: "center", gap: 9, padding: "0 16px", background: "#151515", borderBottom: "1px solid #222" }}>
          {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
            <span key={c} style={{ width: 12, height: 12, borderRadius: "50%", background: c }} />
          ))}
          <span style={{ marginLeft: 14, fontFamily: MONO, fontSize: 15, color: "#777" }}>ekaria.vercel.app</span>
        </div>
        <Img src={staticFile(src)} style={{ display: "block", width: "100%" }} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 2 · "trading moved on-chain. trust never did." */
export function Evolved({ dur, at }: P) {
  const f = useCurrentFrame();
  const swap = at("trust", 0.48) - 4;
  const first = 1 - ramp(f, swap - 6, 10);
  return (
    <Shot dur={dur} orbs={{ intensity: 0.7 }}>
      <Center>
        <div style={{ position: "absolute", opacity: first, filter: `blur(${(1 - first) * 16}px)`, display: "flex", alignItems: "center", gap: 22 }}>
          <Blur text="Trading moved *on-chain.*" start={4} gap={5} size={78} />
          <span style={{ width: 16, height: 16, borderRadius: "50%", background: C.lime, boxShadow: `0 0 20px ${C.lime}`, opacity: ramp(f, 22, 6) }} />
        </div>
        <div style={{ position: "absolute" }}>
          <Blur text="Trust *never* did." start={swap} gap={6} size={110} weight={600} />
        </div>
      </Center>
    </Shot>
  );
}

/* ------------------------------------------------------------------ 3 · light cut "So we rebuilt it." → logo reveal */
export function Rebuilt({ dur, at }: P) {
  const cut = at("meet", 0.5) - 2;
  // two shots, each on its own clock (a nested Shot must not read the parent scene's frame)
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={cut + 2}>
        <RebuiltWords dur={cut + 2} />
      </Sequence>
      <Sequence from={cut}>
        <RebuiltLogo dur={dur - cut} />
      </Sequence>
    </AbsoluteFill>
  );
}

function RebuiltWords({ dur }: { dur: number }) {
  const f = useCurrentFrame();
  {
    const words = ["So", "we", "rebuilt", "it."];
    const offs = [-30, -46, 18, -8];
    return (
      <Shot dur={dur} light push={0.12}>
        <Center>
          <div style={{ display: "flex", alignItems: "baseline", gap: 26 }}>
            {words.map((w, i) => {
              const t = ramp(f, 3 + i * 5, 18, ease);
              return (
                <span key={w} style={{ fontSize: 170, fontWeight: w === "rebuilt" ? 700 : 500, letterSpacing: "-0.05em", color: w === "rebuilt" ? "#5b8a12" : C.ink, transform: `translateY(${offs[i]! * (1 - t * 0.6)}px)`, filter: `blur(${(1 - t) * 30 + Math.max(0, 6 - f / 6)}px)`, opacity: t }}>
                  {w}
                </span>
              );
            })}
          </div>
        </Center>
      </Shot>
    );
  }
}

function RebuiltLogo({ dur }: { dur: number }) {
  const g = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: g, fps, config: { damping: 12, mass: 0.8 } });
  const letters = "ekaria".split("");
  return (
    <Shot dur={dur} orbs={{ intensity: 1.2 }}>
      <Center>
        <div style={{ position: "absolute", width: 900, height: 900, borderRadius: "50%", background: "radial-gradient(circle, rgba(200,255,61,.35), transparent 60%)", transform: `scale(${0.4 + s * 0.8})`, opacity: 1 - ramp(g, 10, 30) * 0.6 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div style={{ transform: `scale(${s}) rotate(${(1 - s) * -160}deg)` }}>
            <Spark size={190} spin={0.3} />
          </div>
          <div style={{ display: "flex" }}>
            {letters.map((l, i) => {
              const t = ramp(g, 6 + i * 2.5, 16, ease);
              return (
                <span key={i} style={{ fontSize: 210, fontWeight: 700, letterSpacing: "-0.06em", opacity: t, filter: `blur(${(1 - t) * 20}px)`, transform: `translateX(${(1 - t) * -30}px)` }}>
                  {l}
                </span>
              );
            })}
          </div>
        </div>
      </Center>
    </Shot>
  );
}

/* ------------------------------------------------------------------ 4 · slot-machine word */
const ROLL = ["scores tokens.", "seals decisions.", "trades on Solana.", "keeps receipts."];
export function Roller({ dur, at }: P) {
  const f = useCurrentFrame();
  // each word rolls in as the narrator says it
  const marks = [at("scores", 0.3) - 3, at("seals", 0.5) - 3, at("trades", 0.78) - 3, Math.min(dur - 22, at("trades", 0.78) + 26)];
  const idx = Math.max(0, marks.filter((m) => f >= m).length - 1);
  const within = f - marks[idx]!;
  const slide = f < marks[0]! ? 0 : ramp(within, 0, 10, ease);
  const H = 130;
  return (
    <Shot dur={dur}>
      <Center>
        <Blur text="An *AI agent* for small Solana tokens." start={2} gap={3} size={44} weight={400} color="#bdbdbd" style={{ position: "absolute", top: 300 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 34, fontSize: 112, fontWeight: 600, letterSpacing: "-0.05em" }}>
          <span style={{ opacity: ramp(f, 6, 10), display: "flex", alignItems: "center", gap: 26 }}>
            <Spark size={84} spin={0.5} />
            Ekaria
          </span>
          <div style={{ position: "relative", height: H, overflow: "hidden", minWidth: 940, textAlign: "left" }}>
            <div style={{ transform: `translateY(${-(idx + slide) * H}px)`, opacity: ramp(f, 12, 8) }}>
              {["", ...ROLL].map((w, i) => (
                <div key={i} style={{ height: H, lineHeight: `${H}px`, color: C.lime, filter: `blur(${i === idx + 1 ? (1 - slide) * 8 : 0}px)` }}>
                  {w}
                </div>
              ))}
            </div>
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 8, height: 4, background: C.lime, transformOrigin: "left", transform: `scaleX(${ramp(within, 4, 14, ease)})`, opacity: 0.8 }} />
          </div>
        </div>
      </Center>
      <Cursor from={[1700, 1000]} to={[1240, 600]} start={8} clickAt={34} />
    </Shot>
  );
}

/* ------------------------------------------------------------------ 5 · stacked type + real tokens */
export function Health({ dur, at }: P) {
  const f = useCurrentFrame();
  const under = at("under", 0.62);
  const count = interpolate(f, [16, under - 6], [0, data.stats.tokensScored], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const toks = [...data.tokens.slice(0, 7), ...data.rejected.filter((t) => !("rescueOnly" in t)).slice(0, 2)];
  const scroll = interpolate(f, [0, dur], [40, -40]);
  return (
    <Shot dur={dur} light push={0.06}>
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ transform: `translateY(${scroll}px)`, textAlign: "center" }}>
          {[-3, -2, -1, 0, 1, 2, 3].map((k) => (
            <div
              key={k}
              style={{
                fontSize: 170,
                fontWeight: 800,
                letterSpacing: "-0.05em",
                lineHeight: 0.92,
                color: k === 0 ? "#6ea316" : "transparent",
                WebkitTextStroke: k === 0 ? undefined : "2px rgba(10,10,10,.12)",
                opacity: ramp(f, 4 + Math.abs(k) * 3, 12),
                filter: k === 0 ? undefined : `blur(${Math.abs(k) * 0.6}px)`,
              }}
            >
              HEALTH
            </div>
          ))}
        </div>
      </AbsoluteFill>
      {toks.map((t, i) => {
        const ang = (i / toks.length) * Math.PI * 2 + f / 90;
        const rx = 780;
        const ry = 250;
        const a = ramp(f, 10 + i * 3, 14, ease);
        const ok = t.score >= 75;
        return (
          <div key={t.mint} style={{ position: "absolute", left: 960 + Math.cos(ang) * rx - 90, top: 440 + Math.sin(ang) * ry - 40, display: "flex", alignItems: "center", gap: 12, padding: "12px 18px 12px 12px", borderRadius: 20, background: "rgba(255,255,255,.75)", boxShadow: "0 20px 40px -20px rgba(0,0,0,.35)", opacity: a, transform: `scale(${0.6 + a * 0.4})`, filter: `blur(${(1 - a) * 10}px)` }}>
            <TokenLogo src={t.icon} sym={t.sym} size={48} />
            <span style={{ fontWeight: 700, fontSize: 26, textDecoration: ok ? "none" : "line-through", color: ok ? C.ink : "#999" }}>{t.sym}</span>
            <span style={{ fontFamily: MONO, fontWeight: 700, fontSize: 24, color: ok ? "#4d7f05" : C.bad }}>{t.score}</span>
          </div>
        );
      })}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 90, textAlign: "center" }}>
        <div style={{ fontSize: 64, fontWeight: 700, letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums", opacity: ramp(f, 14, 10) }}>{fmt(count)} pools scored</div>
        <Blur text="under 75? *skipped.*" start={under} gap={4} size={40} weight={500} accent={C.bad} color="#555" style={{ marginTop: 10 }} />
      </div>
    </Shot>
  );
}

/* ------------------------------------------------------------------ 6 · grid layout (scan / seal / trade) */
export function Grid({ dur, at }: P) {
  const f = useCurrentFrame();
  const cols = [0, 480, 960, 1440, 1920];
  const rows = [0, 360, 720, 1080];
  const d = data.decisions[0]!;
  const cell = (c: number, r: number, at: number, node: ReactNode, align: CSSProperties["justifyContent"] = "center") => {
    const t = ramp(f, at, 14, ease);
    return (
      <div style={{ position: "absolute", left: cols[c], top: rows[r], width: 480, height: 360, display: "flex", alignItems: "center", justifyContent: align, padding: 40, opacity: t, filter: `blur(${(1 - t) * 14}px)`, transform: `scale(${0.94 + t * 0.06})` }}>
        {node}
      </div>
    );
  };
  const word = (w: string, lit = false) => <span style={{ fontSize: 96, fontWeight: lit ? 700 : 500, letterSpacing: "-0.05em", color: lit ? C.lime : C.paper }}>{w}</span>;
  const beat = at("scan", 0.12);
  const sealAt = at("seal", 0.24);
  const tradeAt = at("trade", 0.36);
  return (
    <Shot dur={dur} orbs={{ intensity: 0.6 }} push={0.03}>
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {cols.slice(1, -1).map((x, i) => (
          <line key={`v${i}`} x1={x} x2={x} y1={0} y2={1080 * ramp(f, i * 3, 20)} stroke="rgba(255,255,255,.12)" strokeWidth={2} />
        ))}
        {rows.slice(1, -1).map((y, i) => (
          <line key={`h${i}`} y1={y} y2={y} x1={0} x2={1920 * ramp(f, 4 + i * 3, 20)} stroke="rgba(255,255,255,.12)" strokeWidth={2} />
        ))}
      </svg>
      {cell(1, 1, beat, word("Scan."))}
      {cell(2, 1, sealAt, word("Seal.", true))}
      {cell(3, 1, tradeAt, word("Trade."))}
      {cell(0, 0, beat + 4, <TokenLogo src={data.tokens[0]!.icon} sym={data.tokens[0]!.sym} size={110} />)}
      {cell(3, 0, beat + 8, <span style={{ fontFamily: MONO, fontSize: 30, color: C.lime }}>health {d.health}/100</span>)}
      {cell(0, 2, sealAt + 4, <span style={{ fontFamily: MONO, fontSize: 30, color: "#9a9a9a" }}>receipt #{d.seq}</span>)}
      {cell(1, 2, sealAt + 8, <span style={{ fontFamily: MONO, fontSize: 28, color: C.paper }}>{short(d.hash, 6)}</span>)}
      {cell(2, 0, sealAt + 2, <Spark size={110} spin={0.6} />)}
      {cell(2, 2, tradeAt + 4, <TokenLogo src={data.tokens[1]!.icon} sym={data.tokens[1]!.sym} size={110} />)}
      {cell(3, 2, tradeAt + 8, <Img src={staticFile("brand/solana-logo.svg")} style={{ height: 34 }} />)}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 30, textAlign: "center" }} />
    </Shot>
  );
}

/* ------------------------------------------------------------------ 7 · floating product cards (the chain) */
export function ChainCards({ dur, at }: P) {
  const f = useCurrentFrame();
  const breakAt = at("breaks", 0.55) - 2;
  const broken = f >= breakAt;
  const blocks = [...data.decisions].reverse();
  return (
    <Shot dur={dur} push={0.04}>
      <Card src="shots/agent.png" w={760} rx={10} ry={-18} rz={-3} x={620} y={-200} delay={10} />
      <Card src="shots/verifier.png" w={1040} rx={14} ry={-16} rz={3} x={420} y={110} delay={2} />
      <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(10,10,10,.92) 0%, rgba(10,10,10,.75) 38%, transparent 62%)" }} />
      {/* chain overlay */}
      <div style={{ position: "absolute", left: 160, bottom: 140, display: "flex", alignItems: "center", gap: 0 }}>
        {blocks.map((b, i) => {
          const a = ramp(f, 14 + i * 6, 12, ease);
          const bad = broken && i >= 1;
          const shake = broken && i === 1 && f < breakAt + 12 ? Math.sin(f * 4) * 8 : 0;
          return (
            <div key={b.seq} style={{ display: "flex", alignItems: "center" }}>
              <div style={{ padding: "18px 24px", borderRadius: 18, background: "rgba(16,16,16,.85)", backdropFilter: "blur(10px)", border: `2px solid ${bad ? C.bad : i === blocks.length - 1 ? C.lime : "rgba(255,255,255,.14)"}`, opacity: a, transform: `translateY(${(1 - a) * 30}px) translateX(${shake}px)`, filter: `blur(${(1 - a) * 10}px)` }}>
                <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: "-0.04em", color: bad ? C.bad : C.paper }}>#{b.seq}</div>
                <div style={{ fontFamily: MONO, fontSize: 18, color: "#8a8a8a", textDecoration: broken && i === 1 ? "line-through" : "none" }}>{short(b.hash, 4)}</div>
              </div>
              {i < blocks.length - 1 && <div style={{ width: 70, height: 4, background: broken && i >= 1 ? C.bad : C.lime, opacity: ramp(f, 20 + i * 6, 10), transformOrigin: "left", transform: `scaleX(${ramp(f, 20 + i * 6, 10)})` }} />}
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 160, top: 120 }}>
        <Blur text="every receipt," start={4} gap={4} size={66} weight={500} />
        <Blur text="*chained* on Solana." start={12} gap={4} size={66} weight={500} />
        <Blur text="edit one, *it all breaks.*" start={breakAt + 4} gap={4} size={44} weight={500} accent={C.bad} color="#9a9a9a" style={{ marginTop: 18 }} />
      </div>
    </Shot>
  );
}

/* ------------------------------------------------------------------ 8 · tamper lab */
export function TamperCine({ dur, at }: P) {
  const f = useCurrentFrame();
  const fail = at("solana", 0.55) - 2;
  const glitch = f >= fail && f < fail + 10 ? (f % 2 ? 14 : -14) : 0;
  return (
    <Shot dur={dur} push={0.05} orbs={{ alt: f >= fail ? "#5a1408" : "#2f6b12" }}>
      <Card src="shots/tamper-lab.png" w={980} rx={12} ry={-18} rz={-3} x={470} y={40} delay={0} />
      <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(10,10,10,.9) 0%, rgba(10,10,10,.6) 40%, transparent 60%)" }} />
      <div style={{ position: "absolute", left: 150, top: 330, transform: `translateX(${glitch}px)` }}>
        <Blur text="fake a win?" start={6} gap={5} size={120} weight={600} />
        <div style={{ marginTop: 26, opacity: ramp(f, fail, 6), filter: `blur(${(1 - ramp(f, fail, 6)) * 10}px)` }}>
          <div style={{ fontSize: 72, fontWeight: 700, letterSpacing: "-0.04em", color: C.bad }}>✗ hash doesn&apos;t match</div>
          <div style={{ fontFamily: MONO, fontSize: 26, color: "#9a9a9a", marginTop: 12 }}>your browser ≠ Solana</div>
        </div>
      </div>
      <Cursor from={[1700, 1000]} to={[1180, 540]} start={4} clickAt={26} />
    </Shot>
  );
}

/* ------------------------------------------------------------------ 9 · rug shield */
export function RugCine({ dur, at }: P) {
  const f = useCurrentFrame();
  const r = data.rescue!;
  const sym = r.token.split(" / ")[0]!;
  const tok = [...data.tokens, ...data.rejected].find((t) => t.mint === r.mint);
  const exit = at("sells", 0.45);
  const fly = ramp(f, exit, 22, ease);
  return (
    <Shot dur={dur} orbs={{ alt: f < exit ? "#5a1408" : "#2f6b12", tint: f < exit ? C.bad : C.lime }}>
      <Center>
        <Blur text="smells a rug?" start={4} gap={5} size={120} weight={600} style={{ position: "absolute", top: 230 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 60, marginTop: 120 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 20, opacity: 1 - fly * 0.6, transform: `translateX(${-fly * 40}px)` }}>
            <TokenLogo src={tok?.icon ?? null} sym={sym} size={110} />
            <span style={{ fontSize: 84, fontWeight: 700, letterSpacing: "-0.04em" }}>{sym}</span>
          </div>
          <span style={{ fontSize: 90, color: C.lime, opacity: ramp(f, exit, 8) }}>→</span>
          <span style={{ fontSize: 100, fontWeight: 800, letterSpacing: "-0.05em", color: C.lime, opacity: fly, filter: `blur(${(1 - fly) * 16}px)`, transform: `scale(${0.8 + fly * 0.2})` }}>USDC</span>
        </div>
        <div style={{ position: "absolute", bottom: 170, fontFamily: MONO, fontSize: 28, color: "#9a9a9a", opacity: ramp(f, exit + 18, 10) }}>
          rescue recorded on Solana · {short(r.txSig, 6)}
        </div>
      </Center>
    </Shot>
  );
}

/* ------------------------------------------------------------------ 10 · beat the AI (light) */
export function BeatCine({ dur, at }: P) {
  const f = useCurrentFrame();
  const ask = at("can", 0.45);
  return (
    <Shot dur={dur} light push={0.05}>
      <Card src="shots/beat-the-ai.png" w={1060} rx={10} ry={-14} rz={2} x={330} y={190} delay={0} />
      <div style={{ position: "absolute", left: 150, top: 150 }}>
        <Blur text="its predictions are *sealed* too." start={4} gap={3} size={56} weight={500} accent="#4d7f05" />
        <Blur text="can you *beat the AI?*" start={ask} gap={4} size={96} weight={600} accent="#4d7f05" style={{ marginTop: 12 }} />
      </div>
      <Cursor from={[300, 1000]} to={[860, 700]} start={ask - 10} clickAt={ask + 16} />
    </Shot>
  );
}

/* ------------------------------------------------------------------ 11 · outro */
export function OutroCine({ dur, at }: P) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoAt = at("ekaria", 0.5) - 4;
  const first = 1 - ramp(f, logoAt - 8, 10);
  const s = spring({ frame: f - logoAt, fps, config: { damping: 13 } });
  return (
    <Shot dur={dur + 40} orbs={{ intensity: 1.1 }}>
      <Center>
        <div style={{ position: "absolute", opacity: first, filter: `blur(${(1 - first) * 18}px)` }}>
          <Blur text="Stop trusting." start={4} gap={5} size={110} weight={500} />
          <Blur text="*Start checking.*" start={16} gap={5} size={110} weight={600} />
        </div>
        <div style={{ opacity: s, transform: `scale(${0.85 + s * 0.15})`, filter: `blur(${(1 - s) * 16}px)`, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
            <Spark size={130} spin={0.2} />
            <span style={{ fontSize: 150, fontWeight: 700, letterSpacing: "-0.06em" }}>ekaria</span>
          </div>
          <div style={{ marginTop: 34, fontSize: 40, fontWeight: 500, color: C.lime, letterSpacing: "-0.02em" }}>ekaria.vercel.app</div>
          <div style={{ marginTop: 60, display: "flex", alignItems: "center", gap: 46, opacity: ramp(f, logoAt + 14, 12) }}>
            <Img src={staticFile("brand/solana-logo.svg")} style={{ height: 28 }} />
            <Img src={staticFile("brand/coingecko-api.svg")} style={{ height: 40 }} />
          </div>
        </div>
      </Center>
    </Shot>
  );
}

/* ------------------------------------------------------------------ 10 · the candle game (mirrors /verifier#play) */
const HN = 14; // history candles shown; the last 3 are the round
const G_ALL = makeCandles(HN + 3, 11, (i) => (i < 6 ? 0.7 : i < HN ? (i % 3 ? 0.4 : -0.9) : [1.4, -1.1, 1.8][i - HN]!));
const G_HIST = G_ALL.slice(0, HN);
const G_REAL = G_ALL.slice(HN);
// the player's drawn guess and the agent's sealed guess (illustrative round)
const G_YOU = G_REAL.map((k, i) => ({ o: k.o, c: k.c + [1.2, -1.6, 2]![i]!, h: k.h + 1.4, l: k.l - 0.8 }));
const G_AI = G_REAL.map((k, i) => ({ o: k.o, c: k.c + [0.5, -0.8, 0.9][i]! }));

export function Game({ dur, at }: P) {
  const f = useCurrentFrame();
  const sealAt = at("seals", 0.14);
  const drawAt = at("draw", 0.34);
  const lockAt = at("lock", 0.4);
  const realAt = at("real", 0.6);
  const scoreAt = at("scored", 0.75);
  const askAt = at("can", 0.9);

  // chart geometry (absolute, inside the 1920×1080 frame)
  const X0 = 170;
  const Y0 = 400;
  const W = 1060;
  const H = 470;
  const N = G_ALL.length;
  const step = W / (N + 1);
  const all = [...G_ALL, ...G_YOU];
  const lo = Math.min(...all.map((k) => k.l)) - 2;
  const hi = Math.max(...all.map((k) => k.h)) + 2;
  const y = (p: number) => H - ((p - lo) / (hi - lo)) * H;
  const x = (i: number) => step * (i + 1);
  const bw = step * 0.56;
  const zoneX = x(HN) - step / 2;

  // the player drags each guess into place, one after another
  const drag = (k: number) => ramp(f, drawAt + 1 + k * 7, 7, ease);
  const lockClick = Math.max(lockAt + 8, drawAt + 30);
  const locked = f >= lockClick;
  const secs = Math.max(0, 277 - Math.floor(f / 3));
  const timer = locked ? "locked ✓" : `lock within ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

  // cursor path: idle → each guess handle (dragging) → lock button
  const hx = (k: number) => X0 + x(HN + k) + 6;
  const hy = (k: number, t: number) => Y0 + y(G_YOU[k]!.o + (G_YOU[k]!.c - G_YOU[k]!.o) * t);
  const key = [drawAt - 10, drawAt + 1, drawAt + 8, drawAt + 15, drawAt + 22, lockClick - 6, lockClick];
  const kx = [1500, hx(0), hx(0), hx(1), hx(2), 1060, 1060];
  const ky = [1000, hy(0, 0), hy(0, 1), hy(1, 1), hy(2, 1), 978, 978];
  const cx = interpolate(f, key, kx, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const cy = interpolate(f, key, ky, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const press = Math.max(0, 1 - Math.abs(f - lockClick) / 5);

  const reveal = (k: number) => ramp(f, realAt + k * 6, 10, ease);
  const score = (to: number) => Math.round(interpolate(f, [scoreAt, scoreAt + 24], [0, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }));
  const ask = ramp(f, askAt - 4, 14, ease);
  const stamp = spring({ frame: f - (sealAt + 8), fps: 30, config: { damping: 11, mass: 0.6 } });
  const pct = (k: { o: number; c: number }) => `${k.c >= k.o ? "↗ +" : "↘ "}${(((k.c - k.o) / k.o) * 8).toFixed(2)}%`; // scaled to a 5-minute move

  return (
    <Shot dur={dur} push={0.02} orbs={{ intensity: 0.7 }}>
      <AbsoluteFill style={{ filter: `blur(${ask * 12}px)`, opacity: 1 - ask * 0.55 }}>
        <div style={{ position: "absolute", left: 130, top: 70 }}>
          <div style={{ fontFamily: MONO, fontSize: 24, letterSpacing: "0.2em", color: C.lime, opacity: ramp(f, 2, 10) }}>THE CANDLE GAME</div>
          <Blur text="race its *sealed* predictions." start={4} gap={3} size={78} weight={600} style={{ marginTop: 12 }} />
        </div>

        {/* chart panel */}
        <div style={{ position: "absolute", left: 130, top: 270, width: 1140, height: 760, borderRadius: 28, background: "rgba(20,20,20,.9)", border: `1px solid ${C.line}`, opacity: ramp(f, 4, 12) }} />
        <div style={{ position: "absolute", left: 170, top: 300, opacity: ramp(f, 6, 12) }}>
          <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: "-0.03em" }}>PSOL / SOL</div>
          <div style={{ fontFamily: MONO, fontSize: 20, color: C.mute, marginTop: 4 }}>5-minute candles · live round #289</div>
        </div>
        <div style={{ position: "absolute", right: 1920 - 1230, top: 312, fontFamily: MONO, fontSize: 24, color: locked ? C.paper : C.lime, opacity: ramp(f, 8, 10) }}>{timer}</div>

        <svg width={W} height={H} style={{ position: "absolute", left: X0, top: Y0, overflow: "visible" }}>
          <rect x={zoneX} y={-10} width={W - zoneX + 10} height={H + 20} fill="rgba(200,255,61,.06)" opacity={ramp(f, 10, 12)} />
          <line x1={zoneX} x2={zoneX} y1={-10} y2={H + 10} stroke={C.lime} strokeWidth={2} strokeDasharray="6 7" opacity={ramp(f, 10, 12)} />
          {G_HIST.map((k, i) => {
            const t = ramp(f, 6 + i * 1.6, 8);
            const up = k.c >= k.o;
            const col = up ? "#7fae2c" : "#b4513a";
            return (
              <g key={i} opacity={t}>
                <line x1={x(i)} x2={x(i)} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={2} />
                <rect x={x(i) - bw / 2} y={y(Math.max(k.o, k.c))} width={bw} height={Math.max(3, Math.abs(y(k.o) - y(k.c)))} fill={col} />
              </g>
            );
          })}
          {/* the player's guesses: wick dots + lime body handle, dragged into place */}
          {G_YOU.map((k, i) => {
            const t = drag(i);
            const c = k.o + (k.c - k.o) * t;
            const h = k.o + (k.h - k.o) * t;
            const l = k.o + (k.l - k.o) * t;
            const dim = 1 - reveal(i) * 0.55;
            return (
              <g key={`y${i}`} opacity={ramp(f, drawAt - 6, 8) * dim}>
                <line x1={x(HN + i)} x2={x(HN + i)} y1={y(h)} y2={y(l)} stroke="#fff" strokeWidth={2.5} />
                <rect x={x(HN + i) - bw / 2} y={y(Math.max(k.o, c))} width={bw} height={Math.max(4, Math.abs(y(k.o) - y(c)))} fill="rgba(255,255,255,.18)" stroke="#fff" strokeWidth={2} />
                <rect x={x(HN + i) - bw / 2 - 4} y={y(c) - 5} width={bw + 8} height={10} rx={3} fill={C.lime} />
                <circle cx={x(HN + i)} cy={y(h)} r={8} fill={C.ink} stroke="#fff" strokeWidth={3} />
                <circle cx={x(HN + i)} cy={y(l)} r={8} fill={C.ink} stroke="#fff" strokeWidth={3} />
              </g>
            );
          })}
          {/* what really happened */}
          {G_REAL.map((k, i) => {
            const t = reveal(i);
            const up = k.c >= k.o;
            const col = up ? C.lime : C.bad;
            const top = y(Math.max(k.o, k.c));
            const hgt = Math.max(4, Math.abs(y(k.o) - y(k.c)));
            return (
              <g key={`r${i}`} opacity={t}>
                <line x1={x(HN + i) + bw * 0.9} x2={x(HN + i) + bw * 0.9} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={3} />
                <rect x={x(HN + i) + bw * 0.9 - bw / 2} y={top + hgt * (1 - t)} width={bw} height={hgt * t} fill={col} />
              </g>
            );
          })}
        </svg>
        <div style={{ position: "absolute", left: 170, top: 950, display: "flex", gap: 40, fontFamily: MONO, fontSize: 22, color: C.mute, opacity: ramp(f, drawAt, 10) }}>
          <span>▢ your guess</span>
          <span style={{ color: C.lime, opacity: reveal(0) }}>■ what really happened</span>
        </div>
        {/* lock button */}
        <div style={{ position: "absolute", left: 960, top: 940, padding: "16px 34px", borderRadius: 14, background: locked ? "#1d2a08" : C.lime, color: locked ? C.lime : C.ink, border: `2px solid ${C.lime}`, fontWeight: 700, fontSize: 26, transform: `scale(${1 - press * 0.08})`, opacity: ramp(f, drawAt + 14, 8) * (1 - reveal(0) * 0.6) }}>
          {locked ? "locked ✓" : "lock my guess"}
        </div>

        {/* the agent's sealed receipt */}
        <div style={{ position: "absolute", left: 1330, top: 270, width: 470, opacity: ramp(f, sealAt - 6, 12), transform: `translateY(${(1 - ramp(f, sealAt - 6, 16, ease)) * 60}px)` }}>
          <div style={{ fontSize: 30, color: C.lime, marginBottom: 14, fontWeight: 500 }}>the agent&apos;s call, sealed</div>
          <div style={{ position: "relative", background: "#f4f4f2", color: "#111", fontFamily: MONO, padding: "28px 32px 34px", borderRadius: 6, boxShadow: "0 40px 80px -30px rgba(0,0,0,.9)" }}>
            <div style={{ textAlign: "center", fontWeight: 700, letterSpacing: "0.12em", fontSize: 20 }}>AGENT&apos;S CALL · RECEIPT #0289</div>
            <div style={{ textAlign: "center", color: "#666", fontSize: 17, marginTop: 4 }}>PSOL / SOL</div>
            <div style={{ borderTop: "2px dashed #bbb", margin: "18px 0" }} />
            {G_AI.map((k, i) => {
              const open = reveal(i);
              return (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 20, lineHeight: 1.9 }}>
                  <span style={{ color: "#666" }}>CANDLE {i + 1}</span>
                  <span style={{ position: "relative", minWidth: 150, textAlign: "right" }}>
                    <b style={{ opacity: open }}>{pct(k)}</b>
                    <span style={{ position: "absolute", right: 0, top: 9, width: 150, height: 18, background: "#111", opacity: 1 - open }} />
                  </span>
                </div>
              );
            })}
            <div style={{ borderTop: "2px dashed #bbb", margin: "18px 0" }} />
            {[
              ["SEALED AT", "04:58:54 UTC"],
              ["CANDLE 1 OPENS", "05:05:00 UTC"],
              ["HASH", "553fef…0b33f8"],
            ].map(([a, b]) => (
              <div key={a} style={{ display: "flex", justifyContent: "space-between", fontSize: 17, lineHeight: 1.8 }}>
                <span style={{ color: "#666" }}>{a}</span>
                <b>{b}</b>
              </div>
            ))}
            <div style={{ position: "absolute", left: 120, top: 120, padding: "6px 18px", border: `3px solid ${C.bad}`, color: C.bad, fontWeight: 800, fontSize: 30, letterSpacing: "0.14em", borderRadius: 8, transform: `rotate(-9deg) scale(${2 - stamp})`, opacity: Math.min(1, stamp) * (1 - reveal(0)) }}>🔒 SEALED</div>
          </div>
          {/* scores */}
          <div style={{ display: "flex", gap: 18, marginTop: 26, opacity: ramp(f, scoreAt - 2, 8) }}>
            {[
              ["you", score(74), C.paper],
              ["agent", score(81), C.lime],
            ].map(([k, v, c]) => (
              <div key={k as string} style={{ flex: 1, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 22, padding: "18px 0", textAlign: "center" }}>
                <div style={{ fontSize: 88, fontWeight: 800, letterSpacing: "-0.05em", color: c as string, fontVariantNumeric: "tabular-nums" }}>{v}</div>
                <div style={{ fontFamily: MONO, fontSize: 20, color: C.mute }}>{k} · /100</div>
              </div>
            ))}
          </div>
        </div>

        <svg width={44} height={52} viewBox="0 0 22 26" style={{ position: "absolute", left: cx, top: cy, transform: `scale(${1 - press * 0.18})`, filter: "drop-shadow(0 6px 10px rgba(0,0,0,.5))", opacity: ramp(f, drawAt - 12, 6) * (1 - ramp(f, lockClick + 8, 8)) }}>
          <path d="M1 1 L1 20 L6 15 L9.5 23 L13 21.5 L9.5 14 L16 14 Z" fill="#fff" stroke="#111" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      </AbsoluteFill>

      {/* the question */}
      <Center>
        <div style={{ opacity: ask }}>
          <Blur text="can you *beat the AI?*" start={askAt} gap={4} size={140} weight={700} />
          <div style={{ marginTop: 30, fontFamily: MONO, fontSize: 32, color: C.mute, opacity: ramp(f, askAt + 14, 10) }}>ekaria.vercel.app/verifier#play</div>
        </div>
      </Center>
    </Shot>
  );
}

/* ------------------------------------------------------------------ "try it": real recordings of the live site */
export type ClipId = keyof typeof clips;
/** Playback speed per recording (tightens waits without making the cursor look frantic). */
export const CLIP_RATE: Record<ClipId, number> = { tokens: 1.15, agent: 1.8, verify: 1.25, tamper: 1.4, play: 1.4 };
export const clipFrames = (c: ClipId) => Math.ceil((clips[c].seconds / CLIP_RATE[c]) * 30);

export function TryClip({ dur, clip, path, label }: { dur: number; clip: ClipId; path: string; label: string }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f, fps, config: { damping: 20, mass: 0.9 } });
  const len = clipFrames(clip);
  const W = 1480;
  const video = <OffthreadVideo src={staticFile(clips[clip].file)} playbackRate={CLIP_RATE[clip]} muted style={{ display: "block", width: "100%" }} />;
  return (
    <Shot dur={dur} push={0.015} orbs={{ intensity: 0.8 }}>
      <div style={{ position: "absolute", left: (1920 - W) / 2, top: 34, width: W, transform: `translateY(${(1 - s) * 80}px) scale(${0.94 + s * 0.06})`, opacity: s }}>
        <div style={{ borderRadius: 18, overflow: "hidden", border: "1px solid rgba(255,255,255,.14)", boxShadow: "0 50px 120px -30px rgba(0,0,0,.9), 0 0 80px -20px rgba(200,255,61,.18)", background: "#0a0a0a" }}>
          <div style={{ height: 40, display: "flex", alignItems: "center", gap: 9, padding: "0 18px", background: "#151515", borderBottom: "1px solid #222" }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <span key={c} style={{ width: 12, height: 12, borderRadius: "50%", background: c }} />
            ))}
            <span style={{ marginLeft: 16, padding: "4px 16px", borderRadius: 8, background: "#0d0d0d", fontFamily: MONO, fontSize: 17, color: "#9a9a9a" }}>
              ekaria.vercel.app<span style={{ color: C.paper }}>{path}</span>
            </span>
            <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 16, letterSpacing: "0.16em", color: C.lime }}>TRY IT · {label}</span>
          </div>
          {f < len ? video : <Freeze frame={len - 1}>{video}</Freeze>}
        </div>
      </div>
    </Shot>
  );
}
