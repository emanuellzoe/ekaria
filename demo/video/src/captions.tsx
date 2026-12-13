import { useCurrentFrame, useVideoConfig } from "remotion";
import { C, FONT } from "./ui";

/** Reels-style captions: a few words at a time, the spoken word lit in lime. */
export function Captions({ text, words, lead, seconds }: { text: string; words?: { w: string; t: number }[]; lead: number; seconds: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = (frame - lead) / fps;
  // fall back to evenly spaced words before real timings exist
  const list = words?.length ? words : text.split(" ").map((w, i, a) => ({ w, t: (i / a.length) * seconds }));
  if (t < 0 || t > seconds + 0.4) return null;
  let i = list.findIndex((x, k) => t >= x.t && (k === list.length - 1 || t < list[k + 1]!.t));
  if (i < 0) i = 0;
  // chunks of up to 4 words, breaking after punctuation
  const chunks: number[][] = [];
  let cur: number[] = [];
  list.forEach((x, k) => {
    cur.push(k);
    if (cur.length === 4 || /[.,?!]$/.test(x.w)) {
      chunks.push(cur);
      cur = [];
    }
  });
  if (cur.length) chunks.push(cur);
  const chunk = chunks.find((c) => c.includes(i)) ?? chunks[0]!;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 70, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
      <div style={{ fontFamily: FONT, fontSize: 52, fontWeight: 800, letterSpacing: "-0.03em", textAlign: "center", padding: "10px 22px", background: "rgba(10,10,10,.72)", borderRadius: 14 }}>
        {chunk.map((k) => (
          <span key={k} style={{ color: k === i ? C.lime : C.paper, opacity: k <= i ? 1 : 0.55, marginRight: 14 }}>
            {list[k]!.w.replace(/[.,]$/, "")}
          </span>
        ))}
      </div>
    </div>
  );
}
