/** Voice-over, one line per scene. scripts/elevenlabs.mjs turns each into public/audio/vo-<id>.mp3. */
export const SCENES = [
  { id: "hook", vo: "Every trading bot says the same thing. Trust me." },
  { id: "problem", vo: "But screenshots can be faked, and track records can be edited after the fact. So why would you trust an AI with your money?" },
  { id: "intro", vo: "Meet Ekaria. An AI agent that trades small Solana tokens, and keeps its receipts." },
  {
    id: "gate",
    vo: "Every five minutes, it scores Solana pools from zero to a hundred, using CoinGecko on-chain data. Under seventy-five? It won't touch it. So far, it has scored thousands of them.",
  },
  {
    id: "receipt",
    vo: "Then it reads the chart, picks a plan, and guesses the next three candles. Before it acts, it seals everything it saw and decided on Solana. Receipt first. Trade second.",
  },
  { id: "chain", vo: "Every receipt is chained to the one before it. Delete one, edit one, or reorder them, and the chain breaks, for everyone to see." },
  { id: "tamper", vo: "Don't believe us? Open the Tamper Lab. Fake a win. Pump a score. Your browser re-hashes it and asks Solana. It doesn't match." },
  { id: "rug", vo: "And when a pool starts draining, Rug Shield sells to USDC, and records the rescue on-chain too." },
  { id: "beat", vo: "You can even play against it. The agent's prediction is already sealed. Draw yours, and see who's closer to reality." },
  { id: "outro", vo: "Ekaria. Stop trusting. Start checking." },
] as const;

export type SceneId = (typeof SCENES)[number]["id"];

/** Sound effects, generated once with ElevenLabs sound generation. */
export const SFX = {
  whoosh: { prompt: "fast clean cinematic whoosh transition", seconds: 1.2 },
  impact: { prompt: "deep cinematic sub bass hit impact, short", seconds: 2 },
  tick: { prompt: "soft modern UI click tick", seconds: 0.5 },
  printer: { prompt: "thermal receipt printer printing a short paper receipt, mechanical whirr", seconds: 3 },
  stamp: { prompt: "heavy rubber stamp thud on paper", seconds: 1 },
  glitch: { prompt: "short digital error glitch buzz", seconds: 1.2 },
  chime: { prompt: "bright clean success chime, modern app", seconds: 1.5 },
  alarm: { prompt: "short tense warning alert beep, two pulses", seconds: 1.5 },
  riser: { prompt: "short tension riser swell, cinematic", seconds: 2.5 },
  type: { prompt: "fast keyboard typing, a few keystrokes", seconds: 1.2 },
  pop: { prompt: "cute cartoon pop, bubbly", seconds: 0.6 },
  boing: { prompt: "cartoon boing spring bounce, short", seconds: 0.8 },
  blip: { prompt: "8-bit retro game blip, character speech beep", seconds: 0.6 },
  swipe: { prompt: "quick cartoon swipe exit, swoosh away", seconds: 0.8 },
} as const;

export type SfxId = keyof typeof SFX;

export const MUSIC_PROMPT =
  "Minimal dark electronic instrumental for a tech product launch video, steady 100 bpm, deep bass, crisp hi-hats, subtle synth arps, confident and modern, no vocals";
