import type { Metadata } from "next";
import { Bricolage_Grotesque, Instrument_Serif, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Nav } from "@/components/Nav";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { SnapshotBanner } from "@/components/SnapshotBanner";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-serif", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap" });

export const metadata: Metadata = {
  title: "Ekaria: the AI trader that keeps its receipts",
  description:
    "An autonomous AI agent for long-tail Solana tokens. Every decision is hashed and committed to Solana before it trades, so anyone can verify it.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${serif.variable} ${mono.variable}`}>
      <body className="min-h-screen antialiased">
        <a href="#content" className="skip-link">Skip to content</a>
        <Nav />
        <SnapshotBanner />
        <div id="content">{children}</div>
        <CoinGeckoAttribution />
      </body>
    </html>
  );
}
