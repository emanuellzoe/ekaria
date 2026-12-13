"use client";

import { BeatTheAI } from "@/components/BeatTheAI";
import { PageIntro } from "@/components/Story";

export default function Play() {
  return (
    <div className="grid gap-5">
      <PageIntro
        step="prove"
        title={
          <>
            draw the next 3 candles. <i>beat the ai.</i>
          </>
        }
        why={
          <>
            A candle is 5 minutes of a token&apos;s price: where it opened, where it closed, and how high and low it went. The
            agent predicts the next three and writes its call on Solana <b>before they happen</b>, the same kind of receipt it
            writes before every trade. You draw yours. Closest to reality wins. It&apos;s the fastest way to see why receipts
            matter: the agent can&apos;t change its call once the candles show up.
          </>
        }
      />
      <BeatTheAI showRecord />
    </div>
  );
}
