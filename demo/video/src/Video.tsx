import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from "remotion";
import { Captions } from "./captions";
import { Beat, Chain, Gate, Hook, Intro, Outro, Problem, ReceiptScene, Rug, Tamper } from "./scenes";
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
const MIN_FRAMES: Partial<Record<SceneId, number>> = { hook: 190 }; // the character skit needs room to land its joke
export function sceneFrames(id: SceneId, manifest: Manifest): number {
  const s = SCENES.find((x) => x.id === id)!;
  const secs = manifest.vo[id]?.seconds ?? s.vo.split(" ").length / 2.6;
  return Math.max(MIN_FRAMES[id] ?? 75, Math.ceil(secs * FPS) + VO_LEAD + TAIL);
}

const VIEW: Record<SceneId, (p: { dur: number }) => React.ReactNode> = {
  hook: Hook,
  problem: Problem,
  intro: Intro,
  gate: Gate,
  receipt: ReceiptScene,
  chain: Chain,
  tamper: Tamper,
  rug: Rug,
  beat: Beat,
  outro: Outro,
};

/** Sound cues per scene, in frames from the scene start; they follow the same timings as the animations. */
const CUES: Record<SceneId, (d: number) => [SfxId, number, number?][]> = {
  hook: (d) => [["boing", 4], ["blip", 18, 0.6], ["blip", 26, 0.5], ["pop", 50], ["boing", 54, 0.6], ["blip", 96, 0.6], ["glitch", 118, 0.5], ["swipe", d - 26]],
  problem: (d) => [["whoosh", 0, 0.5], ["type", 38], ["glitch", 72, 0.8], ["tick", Math.round(d * 0.42)]],
  intro: (d) => [["riser", 0, 0.6], ["impact", 10], ["chime", Math.round(d * 0.35) + 12, 0.6]],
  gate: (d) => [["whoosh", 0, 0.5], ...Array.from({ length: 8 }, (_, i) => ["tick", 8 + i * Math.max(6, Math.floor((d * 0.55) / 8)), 0.5] as [SfxId, number, number]), ["stamp", Math.round(d * 0.45), 0.7]],
  receipt: (d) => {
    const scan = Math.round(d * 0.42);
    return [["whoosh", 0, 0.5], ["tick", Math.round(d * 0.22), 0.6], ["riser", scan - 20, 0.4], ["stamp", scan + 26], ["printer", scan + 34, 0.9]];
  },
  chain: (d) => [["whoosh", 0, 0.5], ...[0, 1, 2].map((i) => ["tick", 24 + i * 10, 0.5] as [SfxId, number, number]), ["glitch", Math.round(d * 0.5)]],
  tamper: (d) => [["whoosh", 0, 0.5], ["type", Math.round(d * 0.18)], ["type", Math.round(d * 0.38)], ["glitch", Math.round(d * 0.58) + 16], ["alarm", Math.round(d * 0.58) + 18, 0.5]],
  rug: (d) => [["whoosh", 0, 0.5], ["alarm", Math.round(d * 0.45)], ["stamp", Math.round(d * 0.45) + 10], ["chime", Math.round(d * 0.45) + 26, 0.5]],
  beat: (d) => [["whoosh", 0, 0.5], ["type", Math.round(d * 0.2), 0.6], ["tick", Math.round(d * 0.55)], ["chime", Math.round(d * 0.55) + 30]],
  outro: (d) => [["whoosh", 0, 0.5], ["impact", Math.round(d * 0.45)]],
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
    return (speaking ? 0.08 : 0.2) * fade;
  };

  return (
    <AbsoluteFill style={{ background: "#0a0a0a" }}>
      {manifest.music && <Audio src={staticFile(manifest.music)} volume={musicVolume} loop />}
      {SCENES.map((s, i) => {
        const View = VIEW[s.id];
        const dur = durations[s.id];
        const vo = manifest.vo[s.id];
        return (
          <Sequence key={s.id} from={starts[i]} durationInFrames={dur} name={s.id}>
            <View dur={dur} />
            <Captions text={s.vo} words={vo?.words} lead={VO_LEAD} seconds={vo?.seconds ?? s.vo.split(" ").length / 2.6} />
            {vo && (
              <Sequence from={VO_LEAD}>
                <Audio src={staticFile(vo.file)} volume={1} />
              </Sequence>
            )}
            {CUES[s.id](dur).map(([id, frame, vol = 0.75], k) => {
              const file = manifest.sfx[id];
              return file && frame >= 0 ? (
                <Sequence key={k} from={frame}>
                  <Audio src={staticFile(file)} volume={vol * 0.55} />
                </Sequence>
              ) : null;
            })}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
