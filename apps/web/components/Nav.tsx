"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/#how", label: "how it works" },
  { href: "/tokens", label: "token safety" },
  { href: "/dashboard", label: "the agent" },
  { href: "/feed", label: "rug exits" },
  { href: "/verifier", label: "receipts" },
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
        {pathname === "/" ? (
          <a href="#play" className="nav-cta">
            beat the ai <span aria-hidden="true">↓</span>
          </a>
        ) : (
          <Link
            href="/verifier#play"
            className="nav-cta"
            onClick={(e) => {
              // Already on the receipts page: just switch to the game tab.
              if (pathname === "/verifier") {
                e.preventDefault();
                location.hash = "play";
              }
            }}
          >
            beat the ai <span aria-hidden="true">→</span>
          </Link>
        )}
      </nav>
    </header>
  );
}
