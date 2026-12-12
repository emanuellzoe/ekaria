"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/play", label: "beat the agent" },
  { href: "/dashboard", label: "dashboard" },
  { href: "/tokens", label: "tokens" },
  { href: "/feed", label: "rug shield" },
  { href: "/verifier", label: "verifier" },
  { href: "/console", label: "console" },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/" className="brand" aria-label="Ekaria home">
          <span className="brand-mark" aria-hidden="true" />
          ekaria
        </Link>
        <div className="nav-items">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </div>
        <Link href="/verifier" className="nav-cta">
          verify <span aria-hidden="true">↗</span>
        </Link>
      </nav>
    </header>
  );
}
