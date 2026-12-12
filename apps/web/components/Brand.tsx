/* eslint-disable @next/next/no-img-element */
// Official logo files, unmodified:
// - Solana: solana-foundation/solana-com, apps/web/public/src/img/branding
// - CoinGecko: brand.coingecko.com brand kit ("CG-GT Logos"); dark-background variants
// CoinGecko's attribution guide asks for the logo linked to coingecko.com or its API page,
// with "Data powered by" written next to it, close to the data.

const LOGOS = {
  "solana-logo": { src: "/brands/solana-logo.svg", alt: "Solana", w: 646, h: 96 },
  "solana-mark": { src: "/brands/solana-mark.svg", alt: "Solana", w: 101, h: 88 },
  "coingecko-api": { src: "/brands/coingecko-api.svg", alt: "CoinGecko API", w: 1000, h: 182 },
  "coingecko-logo": { src: "/brands/coingecko-logo.svg", alt: "CoinGecko", w: 1000, h: 219 },
  "coingecko-mark": { src: "/brands/coingecko-mark.svg", alt: "CoinGecko", w: 1000, h: 1011 },
} as const;

type Name = keyof typeof LOGOS;

/** A logo at a fixed height; decorative ones get an empty alt so screen readers skip them. */
export function Logo({ name, height, decorative = false, className }: { name: Name; height: number; decorative?: boolean; className?: string }) {
  const l = LOGOS[name];
  return (
    <img
      src={l.src}
      alt={decorative ? "" : l.alt}
      width={Math.round((l.w / l.h) * height)}
      height={height}
      className={className ? `logo ${className}` : "logo"}
      loading="lazy"
      decoding="async"
    />
  );
}

export const COINGECKO_API_URL = "https://www.coingecko.com/en/api/?utm_source=ekaria&utm_medium=referral";
export const SOLANA_URL = "https://solana.com";

/** "Data powered by [CoinGecko API]", the attribution CoinGecko asks for next to its data. */
export function CoinGeckoCredit({ height = 22, className }: { height?: number; className?: string }) {
  return (
    <p className={className ? `credit ${className}` : "credit"}>
      <span>Data powered by</span>
      <a href={COINGECKO_API_URL} target="_blank" rel="noreferrer" aria-label="CoinGecko API">
        <Logo name="coingecko-api" height={height} decorative />
      </a>
    </p>
  );
}
