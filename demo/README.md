# Demo

Demo video for the submission, built with [Remotion](https://remotion.dev) in `demo/video`.
Voice-over, sound effects and the music bed are generated with ElevenLabs.
Every number on screen (pools scored, receipts, hashes, the rug exit) comes from the real snapshot.

```bash
cd demo/video
pnpm install --ignore-workspace

pnpm data      # pull real numbers + token logos from apps/web/public/snapshot.json
pnpm audio     # needs ELEVENLABS_API_KEY in the repo's .env (gitignored); optional ELEVENLABS_VOICE_ID
pnpm studio    # preview and tweak timing in the browser
pnpm render    # → out/ekaria-demo.mp4 (1920×1080, 30 fps)
```

Scene lengths follow the voice-over: after `pnpm audio`, each scene is as long as its line plus a breath.
Before that, scenes use a reading-speed estimate, so the video still previews silently.

If Remotion's bundled Chrome won't start, render with an installed Chromium browser:
`REMOTION_BROWSER="/Applications/Brave Browser.app/Contents/MacOS/Brave Browser" pnpm render`.

The script (voice lines, sound-effect prompts, music prompt) is in `demo/video/src/script.ts`.
