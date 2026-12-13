import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "./captions";
import { ChainCards, Game, TryClip, clipFrames, type ClipId, Evolved, Grid, Health, OutroCine, Rebuilt, Roller, RugCine, TamperCine } from "./cine";
import { Hook } from "./scenes";
import { SCENES, type SceneId, type SfxId } from "./script";

export type Manifest = {
  vo: Partial<Record<SceneId, { file: string; seconds: number | null; words?: { w: string; t: number }[] }>>;
  sfx: Partial<Record<SfxId, string>>;
  music: string | null;
};
export type Props = { manifest: Manifest; durations: Record<SceneId, number> };

export const FPS = 30;
export const VO_LEAD = 8; // frames of breath before each line
const TAIL = 22; // frames after each line before the next scene

/** Scene length: its voice line (or a reading-speed estimate before audio exists) plus breathing room. */
const MIN_FRAMES: Partial<Record<SceneId, number>> = { hook: 190, rebuilt: 120, roller: 150, grid: 120, chain: 150, game: 360, outro: 150 };
export function sceneFrames(id: SceneId, manifest: Manifest): number {
  const s = SCENES.find((x) => x.id === id)!;
  const secs = manifest.vo[id]?.seconds ?? s.vo.split(" ").length / 2.6;
  const clip = id.startsWith("try_") ? clipFrames(id.slice(4) as ClipId) + 12 : 0; // the recording plays out
  return Math.max(MIN_FRAMES[id] ?? 75, clip, Math.ceil(secs * FPS) + VO_LEAD + TAIL);
}

const TRY = (clip: ClipId, path: string, label: string) => (p: { dur: number }) => <TryClip dur={p.dur} clip={clip} path={path} label={label} />;

export type At = (word: string, fallback: number) => number;
const VIEW: Record<SceneId, (p: { dur: number; at: At }) => React.ReactNode> = {
  hook: Hook,
  evolved: Evolved,
  rebuilt: Rebuilt,
  roller: Roller,
  health: Health,
  grid: Grid,
  chain: ChainCards,
  tamper: TamperCine,
  rug: RugCine,
  game: Game,
  try_tokens: TRY("tokens", "/tokens", "TOKEN SCANNER"),
  try_agent: TRY("agent", "/dashboard", "AGENT"),
  try_verify: TRY("verify", "/verifier", "VERIFY"),
  try_tamper: TRY("tamper", "/verifier", "TAMPER LAB"),
  try_play: TRY("play", "/verifier#play", "CANDLE GAME"),
  outro: OutroCine,
};

/** Sound cues per scene, in frames from the scene start; they follow the same timings as the animations. */
const r = (d: number, k: number) => Math.round(d * k);
const CUES: Record<SceneId, (d: number, at: At) => [SfxId, number, number?][]> = {
  hook: (d) => [["boing", 4], ["blip", 18, 0.6], ["blip", 26, 0.5], ["pop", 50], ["boing", 54, 0.6], ["blip", 96, 0.6], ["glitch", 118, 0.5], ["swipe", d - 26]],
  evolved: (d, at) => [["whoosh", 0, 0.5], ["tick", 22, 0.4], ["swell", at("trust", 0.48) - 30, 0.5]],
  rebuilt: (d, at) => [["whoosh", 2, 0.5], ["impact", at("meet", 0.5) - 2], ["shimmer", at("meet", 0.5) + 2, 0.7]],
  roller: (d, at) => [["whoosh", 0, 0.4], ["tick", 34, 0.6], ["roll", at("scores", 0.3) - 3, 0.5], ["roll", at("seals", 0.5) - 3, 0.5], ["roll", at("trades", 0.78) - 3, 0.5], ["roll", Math.min(d - 22, at("trades", 0.78) + 26), 0.5]],
  health: (d, at) => [["whoosh", 0, 0.5], ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => ["pop", 10 + i * 3, 0.25] as [SfxId, number, number]), ["stamp", at("under", 0.62), 0.5]],
  grid: (d, at) => [["whoosh", 0, 0.4], ["tick", at("scan", 0.12), 0.7], ["stamp", at("seal", 0.24), 0.6], ["tick", at("trade", 0.36), 0.7]],
  chain: (d, at) => [["whoosh", 0, 0.5], ...[0, 1, 2].map((i) => ["tick", 20 + i * 6, 0.45] as [SfxId, number, number]), ["glitch", at("breaks", 0.55) - 2]],
  tamper: (d, at) => [["whoosh", 0, 0.5], ["tick", 26, 0.6], ["type", 34, 0.6], ["glitch", at("solana", 0.55) - 2], ["alarm", at("solana", 0.55), 0.4]],
  rug: (d, at) => [["whoosh", 0, 0.5], ["alarm", 10, 0.45], ["swipe", at("sells", 0.45), 0.7], ["chime", at("sells", 0.45) + 18, 0.6]],
  game: (d, at) => [
    ["whoosh", 0, 0.5],
    ["stamp", at("seals", 0.14) + 8, 0.6],
    ...[0, 1, 2].map((k) => ["tick", at("draw", 0.34) + 1 + k * 7, 0.5] as [SfxId, number, number]),
    ["tick", Math.max(at("lock", 0.4) + 8, at("draw", 0.34) + 30), 0.8],
    ["riser", at("real", 0.6) - 40, 0.35],
    ["chime", at("real", 0.6) + 2, 0.5],
    ["roll", at("scored", 0.75), 0.5],
    ["swell", at("can", 0.9) - 30, 0.45],
    ["impact", at("can", 0.9) + 4, 0.7],
  ],
  try_tokens: () => [["whoosh", 0, 0.5]],
  try_agent: () => [["whoosh", 0, 0.4]],
  try_verify: () => [["whoosh", 0, 0.4]],
  try_tamper: () => [["whoosh", 0, 0.4]],
  try_play: () => [["whoosh", 0, 0.4]],
  outro: (d, at) => [["swell", at("ekaria", 0.5) - 44, 0.5], ["impact", at("ekaria", 0.5) - 4], ["shimmer", at("ekaria", 0.5), 0.6]],
};

export function EkariaDemo({ manifest, durations }: Props) {
  const { durationInFrames } = useVideoConfig();
  let at = 0;
  const starts = SCENES.map((s) => {
    const from = at;
    at += durations[s.id];
    return from;
  });
  // voice-over ranges, to duck the music under speech
  const voRanges = SCENES.map((s, i) => [starts[i]! + VO_LEAD, starts[i]! + VO_LEAD + Math.ceil((manifest.vo[s.id]?.seconds ?? 0) * FPS)] as const);
  const musicVolume = (f: number) => {
    const speaking = voRanges.some(([a, b]) => f >= a - 6 && f <= b + 6);
    const fade = interpolate(f, [0, 30, durationInFrames - 60, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    return (speaking ? 0.16 : 0.42) * fade;
  };

  return (
    <AbsoluteFill style={{ background: "#0a0a0a" }}>
      {manifest.music && <Audio src={staticFile(manifest.music)} volume={musicVolume} loop />}
      {SCENES.map((s, i) => {
        const View = VIEW[s.id];
        const dur = durations[s.id];
        const vo = manifest.vo[s.id];
        // frame (within the scene) where the narrator starts saying `word`
        const at: At = (word, fallback) => {
          const w = vo?.words?.find((x) => x.w.toLowerCase().replace(/[^a-z0-9]/g, "") === word.toLowerCase());
          return w ? VO_LEAD + Math.round(w.t * FPS) : Math.round(dur * fallback);
        };
        return (
          <Sequence key={s.id} from={starts[i]} durationInFrames={dur} name={s.id}>
            <View dur={dur} at={at} />
            {(s.id === "hook" || s.id.startsWith("try_")) && <Captions text={s.vo} words={vo?.words} lead={VO_LEAD} seconds={vo?.seconds ?? s.vo.split(" ").length / 2.6} />}
            {vo && (
              <Sequence from={VO_LEAD}>
                <Audio src={staticFile(vo.file)} volume={1} />
              </Sequence>
            )}
            {CUES[s.id](dur, at).map(([id, frame, vol = 0.75], k) => {
              const file = manifest.sfx[id];
              return file && frame >= 0 ? (
                <Sequence key={k} from={frame}>
                  <Audio src={staticFile(file)} volume={vol * 0.6} />
                </Sequence>
              ) : null;
            })}
          </Sequence>
        );
      })}
      <AbsoluteFill style={{ background: "#000", opacity: interpolate(useCurrentFrame(), [durationInFrames - 18, durationInFrames - 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), pointerEvents: "none" }} />
    </AbsoluteFill>
  );
}
