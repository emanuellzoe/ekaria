"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Overview" },
  { href: "/tokens", label: "Token checker" },
  { href: "/feed", label: "Rug Shield feed" },
  { href: "/verifier", label: "Verifier" },
  { href: "/console", label: "Console" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/" className="brand"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" aria-hidden="true"><path d="M3 7h18M3 12h12m-8 5h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>Ekaria</Link>
        <div className="nav-items">{links.map((l) => <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined}>{l.label}</Link>)}</div>
        <span className="network-label">SOLANA AGENT</span>
      </nav>
    </header>
  );
}
