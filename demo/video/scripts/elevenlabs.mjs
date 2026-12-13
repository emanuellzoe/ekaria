// Generate the demo's voice-over, sound effects and music bed with ElevenLabs.
//
//   ELEVENLABS_API_KEY=...   (put it in the repo's .env; never commit it)
//   ELEVENLABS_VOICE_ID=...  (optional, default below)
//   pnpm audio               (add --force to regenerate files that already exist)
//
// Writes public/audio/*.mp3 and public/audio/manifest.json (voice-over durations drive scene lengths).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SCENES, SFX, MUSIC_PROMPT } from "../src/script.ts";

const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) {
  console.error("ELEVENLABS_API_KEY is not set. Add it to the repo's .env (gitignored), then run again.");
  process.exit(1);
}
const VOICE = process.env.ELEVENLABS_VOICE_ID || "iP95p4xoKVk53GoZ742B"; // "Chris": casual, down-to-earth, sounds like a person talking
const MODEL = process.env.ELEVENLABS_MODEL || "eleven_v3"; // most expressive model; still returns word timings
const FORCE = process.argv.includes("--force");
const API = "https://api.elevenlabs.io/v1";
const dir = new URL("../public/audio/", import.meta.url);
mkdirSync(dir, { recursive: true });

const manifestUrl = new URL("manifest.json", dir);
const manifest = existsSync(manifestUrl) ? JSON.parse(readFileSync(manifestUrl, "utf8")) : { vo: {}, sfx: {}, music: null };

async function call(path, body, accept) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "xi-api-key": KEY, "content-type": "application/json", accept },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
    if (res.ok) return res;
    const msg = (await res.text()).slice(0, 300);
    if (res.status === 429 || res.status >= 500) {
      console.warn(`  ${path} → ${res.status}, retrying…`);
      await new Promise((r) => setTimeout(r, 5_000 * (attempt + 1)));
      continue;
    }
    throw new Error(`${path} → HTTP ${res.status}: ${msg}`);
  }
  throw new Error(`${path} → gave up after retries`);
}

// ---- voice-over (with timestamps, so we know each line's exact length)
for (let i = 0; i < SCENES.length; i++) {
  const s = SCENES[i];
  const file = `vo-${s.id}.mp3`;
  if (!FORCE && manifest.vo[s.id]?.words && existsSync(new URL(file, dir))) continue;
  console.log(`vo  ${s.id}`);
  const res = await call(
    `/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`,
    {
      text: s.vo,
      model_id: MODEL,
      // v3 only takes stability 0 / 0.5 / 1 ("creative" / "natural" / "robust")
      voice_settings: MODEL === "eleven_v3" ? { stability: 0.5, similarity_boost: 0.8 } : { stability: 0.35, similarity_boost: 0.75, style: 0.4, use_speaker_boost: true },
      // keep intonation continuous across scenes (v3 does not take these)
      ...(MODEL === "eleven_v3" ? {} : { previous_text: SCENES[i - 1]?.vo, next_text: SCENES[i + 1]?.vo }),
    },
    "application/json",
  );
  const body = await res.json();
  writeFileSync(new URL(file, dir), Buffer.from(body.audio_base64, "base64"));
  const al = body.alignment ?? { characters: [], character_start_times_seconds: [], character_end_times_seconds: [] };
  const ends = al.character_end_times_seconds;
  // word start times, for the on-screen captions
  const words = [];
  let cur = null;
  al.characters.forEach((ch, k) => {
    if (/\s/.test(ch)) {
      if (cur) words.push(cur);
      cur = null;
    } else if (!cur) cur = { w: ch, t: al.character_start_times_seconds[k] };
    else cur.w += ch;
  });
  if (cur) words.push(cur);
  manifest.vo[s.id] = { file: `audio/${file}`, seconds: ends.length ? ends[ends.length - 1] : null, words };
  writeFileSync(manifestUrl, JSON.stringify(manifest, null, 2));
}

// ---- sound effects
for (const [id, s] of Object.entries(SFX)) {
  const file = `sfx-${id}.mp3`;
  if (!FORCE && manifest.sfx[id] && existsSync(new URL(file, dir))) continue;
  console.log(`sfx ${id}`);
  const res = await call("/sound-generation", { text: s.prompt, duration_seconds: s.seconds, prompt_influence: 0.6 }, "audio/mpeg");
  writeFileSync(new URL(file, dir), Buffer.from(await res.arrayBuffer()));
  manifest.sfx[id] = `audio/${file}`;
  writeFileSync(manifestUrl, JSON.stringify(manifest, null, 2));
}

// ---- music bed (optional: skipped if the account has no music access)
if (FORCE || !manifest.music || !existsSync(new URL("music.mp3", dir))) {
  console.log("music");
  try {
    const res = await call("/music", { prompt: MUSIC_PROMPT, music_length_ms: 140_000 }, "audio/mpeg");
    writeFileSync(new URL("music.mp3", dir), Buffer.from(await res.arrayBuffer()));
    manifest.music = "audio/music.mp3";
  } catch (e) {
    // Free plans have no Music API: build a seamless loop with sound generation instead.
    console.warn(`  music API unavailable (${e.message.slice(0, 60)}…), generating a loop instead`);
    try {
      const res = await call(
        "/sound-generation",
        { text: `${MUSIC_PROMPT}. Seamless loop, steady groove.`, duration_seconds: 22, prompt_influence: 0.5, loop: true },
        "audio/mpeg",
      );
      writeFileSync(new URL("music.mp3", dir), Buffer.from(await res.arrayBuffer()));
      manifest.music = "audio/music.mp3";
    } catch (e2) {
      console.warn(`  music skipped: ${e2.message}`);
      manifest.music = null;
    }
  }
  writeFileSync(manifestUrl, JSON.stringify(manifest, null, 2));
}

// ---- loudness: voice on top, effects under it, music lowest (needs ffmpeg; skipped if missing)
import { execFileSync } from "node:child_process";
import { renameSync } from "node:fs";
const norm = (rel, lufs) => {
  const src = new URL(`../public/${rel}`, import.meta.url).pathname;
  const tmp = src.replace(/\.mp3$/, ".norm.mp3");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", src, "-af", `loudnorm=I=${lufs}:TP=-1.5:LRA=11`, "-ar", "44100", "-b:a", "192k", tmp]);
  renameSync(tmp, src);
};
try {
  for (const v of Object.values(manifest.vo)) norm(v.file, -16);
  for (const f of Object.values(manifest.sfx)) norm(f, -20);
  if (manifest.music) norm(manifest.music, -18);
  console.log("loudness normalised (voice −16, sfx −20, music −18 LUFS)");
} catch (e) {
  console.warn(`loudness step skipped: ${e.message}`);
}

const total = Object.values(manifest.vo).reduce((a, v) => a + (v.seconds ?? 0), 0);
console.log(`done: ${Object.keys(manifest.vo).length} voice lines (${total.toFixed(1)}s), ${Object.keys(manifest.sfx).length} sfx, music: ${!!manifest.music}`);
