/**
 * Voice-over, one line per scene. scripts/elevenlabs.mjs turns each into public/audio/vo-<id>.mp3.
 * Style: cinematic kinetic-type launch film (short lines, lots of air), opened by a character skit.
 */
export const SCENES = [
  { id: "hook", vo: "Every trading bot says the same thing… trust me." },
  { id: "evolved", vo: "Trading moved on-chain. Trust? Never did." },
  { id: "rebuilt", vo: "So… we rebuilt it. Meet Ekaria." },
  { id: "roller", vo: "It's an AI agent for small Solana tokens. It scores them, seals every decision on Solana, and only then trades." },
  { id: "health", vo: "Every five minutes, it checks thousands of pools with CoinGecko data. Under seventy-five? Nope. Skipped." },
  { id: "grid", vo: "Scan. Seal. Trade. The receipt hits the chain before the trade does." },
  { id: "chain", vo: "And every receipt is chained to the last one. Change a single one, and the whole chain breaks. Out in the open." },
  { id: "tamper", vo: "Don't believe us? Fake a win in the Tamper Lab. Solana won't match." },
  { id: "rug", vo: "If a pool starts draining, Rug Shield sells to USDC. And yep, that's on the record too." },
  { id: "game", vo: "Now, the fun part. The AI seals its guess for the next three candles. You draw yours, and lock it in before the timer runs out. Then the real candles close, and both get scored. So… can you beat the AI?" },
  // "try it": real screen recordings of the live site (scripts/record-try.mjs), with captions
  { id: "try_tokens", vo: "Okay, let's actually try it. Not sure about a token? Just search it. PONKE scores ninety-five. Tap it, and you see every factor behind that score, and exactly what's weakest." },
  { id: "try_agent", vo: "The agent page shows what it's doing. Every call it made, trade or skip, with the reason right there. Two hundred seventy-two decisions, all of them on Solana." },
  { id: "try_verify", vo: "On Verify, hit verify all. Your browser re-hashes every single decision, and checks it against what's on Solana. Chain intact. Nothing deleted, nothing edited." },
  { id: "try_tamper", vo: "Now try to cheat. Pick a fake edit, like making a bad call look good. Run it… and boom, tampering detected. One changed number, and every receipt after it breaks." },
  { id: "try_play", vo: "And the candle game. It's a past window with three candles hidden. Drag yours where you think they'll go, lock it in, and see who called it better. This time? The agent won. Your turn." },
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
