import type { Metadata } from "next";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { SnapshotBanner } from "@/components/SnapshotBanner";

export const metadata: Metadata = {
  title: "Ekaria: verifiable AI agent for long-tail Solana tokens",
  description: "Health Gate, Regime Brain, Proof Layer and Rug Shield.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <Nav />
        <SnapshotBanner />
        <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
        <CoinGeckoAttribution />
      </body>
    </html>
  );
}
