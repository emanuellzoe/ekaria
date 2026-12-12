import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { USDC_MINT, type RunMode } from "@ekaria/shared";
import { getMint } from "./spl.js";
import { quote, swap } from "./jupiter.js";

export interface Fill {
  side: "buy" | "sell";
  mint: string;
  qty: number; // token
  priceUsd: number;
  sizeUsd: number;
  swapSig: string | null;
  simulated: boolean;
  priceImpactPct: number;
}

/**
 * Eksekusi order.
 * - dry/paper: fills are simulated at the live price (paper still asks Jupiter for a quote to get price impact when it can)
 * - live: quote + swap mainnet
 */
export async function execute(
  mode: RunMode,
  o: { side: "buy" | "sell"; mint: string; sizeUsd: number; qty?: number },
  priceUsd: number,
  slippageBps: number,
  ctx: { conn?: Connection; signer?: Keypair },
): Promise<Fill> {
  const sim = (impact = 0): Fill => {
    const slip = 1 + (o.side === "buy" ? 1 : -1) * (slippageBps / 20_000); // asumsi setengah slippage maksimum
    const px = priceUsd * slip;
    const qty = o.side === "buy" ? o.sizeUsd / px : (o.qty ?? 0);
    return { side: o.side, mint: o.mint, qty, priceUsd: px, sizeUsd: qty * px, swapSig: null, simulated: true, priceImpactPct: impact };
  };
  if (mode !== "live") return sim();
  if (!ctx.conn || !ctx.signer) throw new Error("live mode needs a connection and a signer");

  const tokenDecimals = await getMint(ctx.conn, new PublicKey(o.mint));
  if (o.side === "buy") {
    const amount = BigInt(Math.floor(o.sizeUsd * 1e6)); // USDC 6 desimal
    const q = await quote(USDC_MINT, o.mint, amount, slippageBps);
    const sig = await swap(q, ctx.signer, ctx.conn);
    const qty = Number(q.outAmount) / 10 ** tokenDecimals;
    return { side: "buy", mint: o.mint, qty, priceUsd: o.sizeUsd / qty, sizeUsd: o.sizeUsd, swapSig: sig, simulated: false, priceImpactPct: Number(q.priceImpactPct) * 100 };
  }
  const amount = BigInt(Math.floor((o.qty ?? 0) * 10 ** tokenDecimals));
  const q = await quote(o.mint, USDC_MINT, amount, slippageBps);
  const sig = await swap(q, ctx.signer, ctx.conn);
  const usd = Number(q.outAmount) / 1e6;
  return { side: "sell", mint: o.mint, qty: o.qty ?? 0, priceUsd: usd / (o.qty || 1), sizeUsd: usd, swapSig: sig, simulated: false, priceImpactPct: Number(q.priceImpactPct) * 100 };
}

/** Check price impact before entering (used by risk). On failure, assume high impact. */
export async function probeImpactPct(mint: string, sizeUsd: number, slippageBps: number): Promise<number> {
  try {
    const q = await quote(USDC_MINT, mint, BigInt(Math.floor(sizeUsd * 1e6)), slippageBps);
    return Number(q.priceImpactPct) * 100;
  } catch {
    return 100;
  }
}
