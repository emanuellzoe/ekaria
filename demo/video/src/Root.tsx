import { Composition, staticFile } from "remotion";
import { EkariaDemo, FPS, sceneFrames, type Manifest, type Props } from "./Video";
import { SCENES, type SceneId } from "./script";

const EMPTY: Manifest = { vo: {}, sfx: {}, music: null };

export const Root = () => (
  <Composition
    id="EkariaDemo"
    component={EkariaDemo}
    width={1920}
    height={1080}
    fps={FPS}
    durationInFrames={300}
    defaultProps={{ manifest: EMPTY, durations: {} as Props["durations"] }}
    calculateMetadata={async () => {
      // Audio is optional: before `pnpm audio` runs, scenes use reading-speed estimates.
      const manifest: Manifest = await fetch(staticFile("audio/manifest.json"))
        .then((r) => (r.ok ? r.json() : EMPTY))
        .catch(() => EMPTY);
      const durations = Object.fromEntries(SCENES.map((s) => [s.id, sceneFrames(s.id, manifest)])) as Record<SceneId, number>;
      const total = Object.values(durations).reduce((a, b) => a + b, 0);
      return { durationInFrames: total, props: { manifest, durations } };
    }}
  />
);
