import Link from "next/link";

export function CoinGeckoAttribution() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div>
          <p className="footer-word">ekaria</p>
          <p className="footer-note">Built for the Long Tail hackathon. Paper trading on Solana devnet, no real funds.</p>
        </div>
        <nav className="footer-links" aria-label="Footer">
          <Link href="/dashboard">dashboard</Link>
          <Link href="/tokens">tokens</Link>
          <Link href="/verifier">verifier</Link>
          <a href="https://github.com/emanuellzoe/ekaria" target="_blank" rel="noreferrer">github ↗</a>
        </nav>
        <p className="footer-data">
          Data by{" "}
          <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">
            Coingecko API
          </a>
        </p>
      </div>
    </footer>
  );
}
