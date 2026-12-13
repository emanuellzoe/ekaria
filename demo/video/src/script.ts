/**
 * Voice-over, one line per scene. scripts/elevenlabs.mjs turns each into public/audio/vo-<id>.mp3.
 * Style: cinematic kinetic-type launch film (short lines, lots of air), opened by a character skit.
 */
export const SCENES = [
  { id: "hook", vo: "Every trading bot says the same thing. Trust me." },
  { id: "evolved", vo: "Trading moved on-chain. Trust never did." },
  { id: "rebuilt", vo: "So we rebuilt it. Meet Ekaria." },
  { id: "roller", vo: "An AI agent for small Solana tokens. It scores them, seals every decision on Solana, and only then trades." },
  { id: "health", vo: "Every five minutes, thousands of pools get a health score from CoinGecko data. Under seventy-five? Skipped." },
  { id: "grid", vo: "Scan. Seal. Trade. Every receipt goes on-chain before the move." },
  { id: "chain", vo: "Each one is chained to the last. Edit a single receipt, and the whole chain breaks, for everyone to see." },
  { id: "tamper", vo: "Try it. Fake a win in the Tamper Lab. Solana won't match." },
  { id: "rug", vo: "When a pool starts draining, Rug Shield sells to USDC. On the record." },
  { id: "beat", vo: "Its predictions are sealed too. Can you beat the AI?" },
  { id: "outro", vo: "Stop trusting. Start checking. Ekaria." },
] as const;

export type SceneId = (typeof SCENES)[number]["id"];

/** Sound effects, generated once with ElevenLabs sound generation. */
export const SFX = {
  whoosh: { prompt: "soft airy cinematic whoosh transition, clean", seconds: 1.2 },
  impact: { prompt: "deep cinematic sub bass hit impact, short, warm", seconds: 2 },
  tick: { prompt: "soft modern UI click tick", seconds: 0.5 },
  stamp: { prompt: "heavy rubber stamp thud on paper", seconds: 1 },
  glitch: { prompt: "short digital error glitch buzz", seconds: 1.2 },
  chime: { prompt: "bright clean success chime, modern app", seconds: 1.5 },
  alarm: { prompt: "short tense warning alert beep, two pulses", seconds: 1.5 },
  riser: { prompt: "short airy tension riser swell, cinematic", seconds: 2.5 },
  type: { prompt: "fast keyboard typing, a few keystrokes", seconds: 1.2 },
  pop: { prompt: "cute cartoon pop, bubbly", seconds: 0.6 },
  boing: { prompt: "cartoon boing spring bounce, short", seconds: 0.8 },
  blip: { prompt: "8-bit retro game blip, character speech beep", seconds: 0.6 },
  swipe: { prompt: "quick cartoon swipe exit, swoosh away", seconds: 0.8 },
  shimmer: { prompt: "magical sparkle shimmer, short, airy, glassy", seconds: 1.5 },
  roll: { prompt: "slot machine reel clicking, quick mechanical rolling ticks", seconds: 0.8 },
  swell: { prompt: "reverse cymbal swell rising into a hit, soft", seconds: 1.5 },
} as const;

export type SfxId = keyof typeof SFX;

export const MUSIC_PROMPT =
  "Uplifting minimal electronic instrumental for a sleek tech product launch film, 110 bpm, warm sub bass, soft punchy kicks, plucky bright synths, airy pads, confident and optimistic, builds gently, no vocals";
