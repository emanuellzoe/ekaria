import Link from "next/link";
import { EkariaMark } from "@/components/EkariaLogo";
import { CoinGeckoCredit, Logo, SOLANA_URL } from "@/components/Brand";

export function CoinGeckoAttribution() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <p className="footer-word">
            <EkariaMark size={84} color="var(--color-wind)" /> ekaria
          </p>
          <p className="footer-note">Built for the Long Tail hackathon. Paper trading on Solana devnet, no real funds.</p>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link href="/#how">how it works</Link>
          <Link href="/verifier#play">beat the ai</Link>
          <Link href="/verifier">verify &amp; play</Link>
          <Link href="/console">operator console</Link>
          <a href="https://github.com/emanuellzoe/ekaria" target="_blank" rel="noreferrer">github ↗</a>
        </nav>
        <div className="footer-data">
          <CoinGeckoCredit height={24} />
          <p className="credit">
            <span>Receipts committed on</span>
            <a href={SOLANA_URL} target="_blank" rel="noreferrer" aria-label="Solana">
              <Logo name="solana-logo" height={16} decorative />
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
