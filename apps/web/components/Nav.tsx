"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STORY } from "@/components/Story";

const links = STORY;

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/" className="brand" aria-label="Ekaria home">
          <span className="brand-dot" aria-hidden="true" />
          ekaria
        </Link>
        <div className="nav-items">
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined} title={l.hint}>
              {l.page}
            </Link>
          ))}
        </div>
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
          Beat the AI
        </Link>
      </nav>
    </header>
  );
}
