import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { loadFont } from "@remotion/google-fonts/Geist";
import { loadFont as loadMono } from "@remotion/google-fonts/GeistMono";

const { fontFamily } = loadFont("normal", { weights: ["400", "500", "600", "700", "800"], subsets: ["latin"] });
const { fontFamily: monoFamily } = loadMono("normal", { weights: ["400", "500", "600", "700"], subsets: ["latin"] });

export const C = {
  ink: "#0a0a0a",
  panel: "#141414",
  line: "#262626",
  mute: "#8f8f8f",
  paper: "#f4f4f4",
  lime: "#c8ff3d",
  bad: "#ff5b3a",
  warn: "#ffb547",
};
export const FONT = fontFamily;
export const MONO = monoFamily;

/** 0→1 between two frames, eased. */
export const ramp = (f: number, start: number, dur: number, ease = Easing.bezier(0.2, 0.8, 0.2, 1)) =>
  interpolate(f, [start, start + dur], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

export function useSpring(delay = 0, damping = 16) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, mass: 0.7 } });
}

export const Stage = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <AbsoluteFill style={{ background: C.ink, color: C.paper, fontFamily: FONT, ...style }}>
    <Grain />
    {children}
  </AbsoluteFill>
);

/** Subtle lime glow + vignette so black never looks flat. */
const Grain = () => (
  <AbsoluteFill
    style={{
      background: `radial-gradient(60% 50% at 50% 0%, rgba(200,255,61,.07), transparent 70%), radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(0,0,0,.55))`,
    }}
  />
);

/** Words rise in one after another. */
export function Words({ text, start = 0, gap = 4, style, color }: { text: string; start?: number; gap?: number; style?: CSSProperties; color?: string }) {
  const frame = useCurrentFrame();
  return (
    <span style={{ display: "inline", ...style }}>
      {text.split(" ").map((w, i) => {
        const t = ramp(frame, start + i * gap, 14);
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", paddingBottom: "0.08em" }}>
            <span style={{ display: "inline-block", transform: `translateY(${(1 - t) * 105}%)`, opacity: t, color }}>{w}&nbsp;</span>
          </span>
        );
      })}
    </span>
  );
}

export const Kicker = ({ children, style }: { children: ReactNode; style?: CSSProperties }) => (
  <div style={{ fontFamily: MONO, fontSize: 22, letterSpacing: "0.12em", textTransform: "uppercase", color: C.lime, ...style }}>{children}</div>
);

export const Big = ({ children, size = 150, style }: { children: ReactNode; size?: number; style?: CSSProperties }) => (
  <div style={{ fontSize: size, fontWeight: 800, letterSpacing: "-0.065em", lineHeight: 0.9, ...style }}>{children}</div>
);

export function EkariaMark({ size = 120, seam = 1 }: { size?: number; seam?: number }) {
  const id = `m${size}`;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c8ff3d" />
          <stop offset=".34" stopColor="#e2ff8f" />
          <stop offset=".7" stopColor="#9fd12a" />
          <stop offset="1" stopColor="#f4f4f4" />
        </linearGradient>
        <mask id={id}>
          <circle cx="50" cy="50" r="48" fill="#fff" />
          <rect x="50" y="46.5" width={50 * seam} height="7" fill="#000" />
          <path d="M44 20 H56 Q56 46.5 84 46.5 V53.5 Q56 53.5 56 80 H44 Q44 53.5 16 53.5 V46.5 Q44 46.5 44 20Z" fill="#000" />
        </mask>
      </defs>
      <rect width="100" height="100" fill={`url(#g${id})`} mask={`url(#${id})`} />
    </svg>
  );
}

export const TokenLogo = ({ src, sym, size = 56 }: { src: string | null; sym: string; size?: number }) =>
  src ? (
    <Img src={staticFile(src)} style={{ width: size, height: size, borderRadius: "50%", objectFit: "cover", flex: "none", background: "#1a1a1a" }} />
  ) : (
    <div style={{ width: size, height: size, borderRadius: "50%", background: "#1c1c1c", color: C.lime, display: "grid", placeItems: "center", fontFamily: MONO, fontWeight: 700, fontSize: size * 0.4 }}>
      {sym[0]}
    </div>
  );

export const short = (s: string, n = 4) => (s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s);

/** Deterministic candle series (seeded), so every render looks the same. */
export function makeCandles(n: number, seed: number, drift: (i: number) => number = (i: number) => (i < n * 0.55 ? 1.2 : (i % 2 ? -0.6 : 0.6))) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let p = 50;
  return Array.from({ length: n }, (_, i) => {
    const o = p;
    const c = o + drift(i) + (rnd() - 0.5) * 5;
    const h = Math.max(o, c) + rnd() * 2.4;
    const l = Math.min(o, c) - rnd() * 2.4;
    p = c;
    return { o, c, h, l };
  });
}
export type Candle = ReturnType<typeof makeCandles>[number];

/** A candle chart that draws itself; `guess` candles render dashed. */
export function Candles({
  candles,
  width,
  height,
  start = 0,
  every = 2,
  guessFrom = Infinity,
  guessStart = 0,
  lo,
  hi,
  guessColor = C.lime,
}: {
  candles: Candle[];
  width: number;
  height: number;
  start?: number;
  every?: number;
  guessFrom?: number;
  guessStart?: number;
  lo?: number;
  hi?: number;
  guessColor?: string;
}) {
  const frame = useCurrentFrame();
  const LO = lo ?? Math.min(...candles.map((k) => k.l)) - 2;
  const HI = hi ?? Math.max(...candles.map((k) => k.h)) + 2;
  const y = (v: number) => height - ((v - LO) / (HI - LO)) * height;
  const step = width / (candles.length + 1);
  return (
    <svg width={width} height={height} style={{ overflow: "visible" }}>
      {candles.map((k, i) => {
        const guess = i >= guessFrom;
        const t = guess ? ramp(frame, guessStart + (i - guessFrom) * 9, 12) : ramp(frame, start + i * every, 10);
        const x = i * step + step / 2 + (guess ? step * 0.6 : 0);
        const up = k.c >= k.o;
        const col = guess ? guessColor : up ? C.lime : C.bad;
        const top = y(Math.max(k.o, k.c));
        const h = Math.max(3, Math.abs(y(k.o) - y(k.c)));
        return (
          <g key={i} opacity={t} transform={`translate(0 ${(1 - t) * 18})`}>
            <line x1={x} x2={x} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={2.4} strokeDasharray={guess ? "5 4" : undefined} />
            <rect
              x={x - step * 0.32}
              width={step * 0.64}
              y={top}
              height={h}
              rx={2}
              fill={guess ? "none" : col}
              stroke={guess ? col : "none"}
              strokeWidth={2.6}
              strokeDasharray={guess ? "6 4" : undefined}
            />
          </g>
        );
      })}
    </svg>
  );
}

/** A thermal receipt card. */
export function ReceiptCard({ rows, title, sub, quote, foot, width = 560, stamp }: { rows: [string, string][]; title: string; sub: string; quote?: string; foot?: ReactNode; width?: number; stamp?: ReactNode }) {
  return (
    <div style={{ position: "relative", width, background: "#f4f4f2", color: "#111", fontFamily: MONO, padding: "34px 40px 46px", boxShadow: "0 40px 80px -30px rgba(0,0,0,.9)", clipPath: "polygon(0 0,100% 0,100% 100%,97% 98.4%,94% 100%,91% 98.4%,88% 100%,85% 98.4%,82% 100%,79% 98.4%,76% 100%,73% 98.4%,70% 100%,67% 98.4%,64% 100%,61% 98.4%,58% 100%,55% 98.4%,52% 100%,49% 98.4%,46% 100%,43% 98.4%,40% 100%,37% 98.4%,34% 100%,31% 98.4%,28% 100%,25% 98.4%,22% 100%,19% 98.4%,16% 100%,13% 98.4%,10% 100%,7% 98.4%,4% 100%,0 98.4%)" }}>
      <div style={{ textAlign: "center", fontWeight: 700, letterSpacing: "0.16em", fontSize: 22 }}>{title}</div>
      <div style={{ textAlign: "center", color: "#666", fontSize: 18, marginTop: 6 }}>{sub}</div>
      <div style={{ borderTop: "2px dashed #bbb", margin: "20px 0" }} />
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 20, lineHeight: 1.65 }}>
          <span style={{ color: "#666" }}>{k}</span>
          <b>{v}</b>
        </div>
      ))}
      {quote && (
        <>
          <div style={{ borderTop: "2px dashed #bbb", margin: "20px 0" }} />
          <div style={{ fontFamily: "Georgia, serif", fontStyle: "italic", fontSize: 22, lineHeight: 1.4 }}>“{quote}”</div>
        </>
      )}
      {foot && (
        <>
          <div style={{ borderTop: "2px dashed #bbb", margin: "20px 0" }} />
          {foot}
        </>
      )}
      {stamp}
    </div>
  );
}

export const Barcode = ({ seed = 7, width = 420 }: { seed?: number; width?: number }) => {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const bars = Array.from({ length: 64 }, () => 1 + Math.floor(rnd() * 3));
  const total = bars.reduce((a, b) => a + b, 0) * 1.6;
  let x = 0;
  return (
    <svg width={width} height={70} viewBox={`0 0 ${total} 70`} preserveAspectRatio="none" style={{ display: "block", margin: "18px auto 0" }}>
      {bars.map((w, i) => {
        const r = i % 2 === 0 ? <rect key={i} x={x} width={w} height={70} fill="#111" /> : null;
        x += w * 1.6;
        return r;
      })}
    </svg>
  );
};

export const BrandRow = ({ opacity = 1 }: { opacity?: number }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 48, opacity }}>
    <Img src={staticFile("brand/solana-logo.svg")} style={{ height: 30 }} />
    <Img src={staticFile("brand/coingecko-api.svg")} style={{ height: 42 }} />
  </div>
);
