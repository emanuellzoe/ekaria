import Link from "next/link";

const links = [
  { href: "/", label: "Overview" },
  { href: "/tokens", label: "Token checker" },
  { href: "/feed", label: "Rug Shield feed" },
  { href: "/verifier", label: "Verifier" },
  { href: "/console", label: "Console" },
];

export function Nav() {
  return (
    <header className="border-b border-line">
      <nav className="mx-auto flex max-w-6xl items-center gap-6 px-6 py-4 text-sm">
        <Link href="/" className="font-semibold tracking-tight text-wind">
          Ekaria
        </Link>
        {links.slice(1).map((l) => (
          <Link key={l.href} href={l.href} className="text-mute hover:text-white">
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
