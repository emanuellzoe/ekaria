"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { STORY } from "@/components/Story";
import { EkariaMark } from "@/components/EkariaLogo";

const links = STORY;

export function Nav() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/" className="brand" aria-label="Ekaria home">
          <EkariaMark size={30} color="var(--color-wind)" />
          ekaria
        </Link>
        <div className="nav-items">
          <Link href="/#how" className="nav-how">
            how it works
          </Link>
          {links.map((l) => (
            <Link key={l.href} href={l.href} aria-current={pathname === l.href ? "page" : undefined} title={l.title}>
              <span className="nav-n" aria-hidden="true">
                {l.n}
              </span>
              <span className="nav-txt">
                {l.page}
                <small>{l.hint}</small>
              </span>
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
          beat the ai <span aria-hidden="true">→</span>
        </Link>
      </nav>
    </header>
  );
}
