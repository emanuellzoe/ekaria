import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { C } from "./ui";

/**
 * Original pixel-art characters for the hook (Instagram-style character skit).
 *  - Eki: Ekaria's mascot, a little lime blob with a ✦ antenna. Skeptical, asks for receipts.
 *  - TrustMeBot: a shady trading bot in sunglasses with a gold chain.
 */

type Grid = string[];
function Pixels({ grid, palette, px, x = 0, y = 0 }: { grid: Grid; palette: Record<string, string>; px: number; x?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {grid.flatMap((row, r) =>
        [...row].map((ch, c) => (palette[ch] ? <rect key={`${r}-${c}`} x={c * px} y={r * px} width={px + 0.6} height={px + 0.6} fill={palette[ch]} /> : null)),
      )}
    </g>
  );
}

// 14 × 14, eyes drawn separately so they can blink, squint and look around
const EKI: Grid = [
  "......LL......",
  ".....LLLL.....",
  "......LL......",
  "......DD......",
  "...XXXXXXXX...",
  "..XXXXXXXXXX..",
  ".XXXXXXXXXXXX.",
  ".XXXXXXXXXXXX.",
  ".XXXXXXXXXXXX.",
  ".XXXXXXXXXXXX.",
  ".XCXXXXXXXXCX.",
  ".XXXXXXXXXXXX.",
  "..XXXXXXXXXX..",
  "...DD....DD...",
];
const EKI_PAL = { X: C.lime, L: "#e2ff8f", D: "#9fd12a", C: "#9fd12a" };

const BOT: Grid = [
  "......AA......",
  "......AA......",
  "..GGGGGGGGGG..",
  "..GHHHHHHHHG..",
  "..GHHHHHHHHG..",
  "..GSSSSHSSSSG.",
  "..GSSSSSSSSSG.",
  "..GHSSHHHSSHG.",
  "..GHHHHHHHHG..",
  "..GHHHMMMMHG..",
  "..GHHHHHHHHG..",
  "..GGGGGGGGGG..",
  "...YYYYYYYY...",
  "....YY..YY....",
  "...GGG..GGG...",
];
const BOT_PAL = { G: "#3a3a3a", H: "#6b6b6b", S: "#0a0a0a", M: "#111", Y: "#e6b422", A: C.bad };

export function Eki({ size = 280, look = 0, mood = "open", bob = true }: { size?: number; look?: number; mood?: "open" | "squint" | "happy"; bob?: boolean }) {
  const frame = useCurrentFrame();
  const px = size / 14;
  const blink = frame % 70 > 64; // blink every ~2.3s
  const dy = bob ? Math.sin(frame / 7) * px * 0.25 : 0;
  const ex = look * px; // eyes look left (-1) / right (+1)
  const eye = (cx: number) => {
    const x = (cx + 0.15) * px + ex;
    if (mood === "happy") return <path key={cx} d={`M${x} ${8.6 * px} q${px} ${-px * 1.1} ${px * 2} 0`} stroke={C.ink} strokeWidth={px * 0.6} fill="none" />;
    if (mood === "squint" || blink) return <rect key={cx} x={x} y={8.3 * px} width={px * 2} height={px * 0.55} fill={C.ink} />;
    return (
      <g key={cx}>
        <rect x={x} y={7 * px} width={px * 2} height={px * 2.4} fill={C.ink} />
        <rect x={x + px * 1.15} y={7.2 * px} width={px * 0.6} height={px * 0.6} fill="#fff" />
      </g>
    );
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: "visible", transform: `translateY(${dy}px)` }}>
      <Pixels grid={EKI} palette={EKI_PAL} px={px} />
      {eye(3)}
      {eye(9)}
      {mood === "squint" && <rect x={3 * px + ex} y={6.6 * px} width={px * 2.2} height={px * 0.45} fill={C.ink} transform={`rotate(12 ${4 * px} ${6.8 * px})`} />}
      <rect x={6 * px} y={10.6 * px} width={px * 2} height={px * (mood === "happy" ? 0.9 : 0.5)} fill={C.ink} />
    </svg>
  );
}

export function TrustMeBot({ size = 300, sweat = 0 }: { size?: number; sweat?: number }) {
  const frame = useCurrentFrame();
  const px = size / 14;
  const sway = Math.sin(frame / 9) * 3;
  return (
    <svg width={size} height={size * (15 / 14)} viewBox={`0 0 ${size} ${size * (15 / 14)}`} style={{ overflow: "visible", transform: `rotate(${sway}deg)` }}>
      <Pixels grid={BOT} palette={BOT_PAL} px={px} />
      {/* glint on the sunglasses */}
      <rect x={4 * px} y={5.2 * px} width={px * 0.7} height={px * 0.7} fill="#fff" opacity={frame % 50 < 8 ? 1 : 0.25} />
      {sweat > 0 && <rect x={12.4 * px} y={(3 + sweat * 3) * px} width={px * 0.8} height={px * 1.3} fill="#7fd3ff" opacity={1 - sweat * 0.6} />}
    </svg>
  );
}

/** Pixel speech bubble whose text types on. */
export function Bubble({ text, start, side = "left", color = C.paper, bg = "#f4f4f4", fg = C.ink, size = 44 }: { text: string; start: number; side?: "left" | "right"; color?: string; bg?: string; fg?: string; size?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame: frame - start, fps, config: { damping: 11, mass: 0.6 } });
  const shown = text.slice(0, Math.max(0, Math.floor(interpolate(frame, [start + 3, start + 3 + text.length * 1.4], [0, text.length], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }))));
  return (
    <div style={{ position: "relative", transform: `scale(${pop})`, transformOrigin: side === "left" ? "10% 100%" : "90% 100%", opacity: pop > 0.02 ? 1 : 0 }}>
      <div style={{ background: bg, color: fg, padding: "22px 30px", fontSize: size, fontWeight: 800, letterSpacing: "-0.03em", boxShadow: `0 0 0 6px ${C.ink}, 0 0 0 10px ${color}`, whiteSpace: "nowrap", minHeight: size * 1.2 }}>
        {shown}
      </div>
      <div style={{ position: "absolute", bottom: -26, [side === "left" ? "left" : "right"]: 40, width: 0, height: 0, borderLeft: "18px solid transparent", borderRight: "18px solid transparent", borderTop: `26px solid ${bg}` }} />
    </div>
  );
}
