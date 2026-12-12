import { Connection, Keypair, VersionedTransaction } from "@solana/web3.js";
import { config } from "../config.js";
import { logger } from "../log.js";

const log = logger("executor");

export interface Quote {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: string;
  slippageBps: number;
  [k: string]: unknown;
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { "content-type": "application/json" };
  if (config.JUPITER_API_KEY) h["x-api-key"] = config.JUPITER_API_KEY;
  return h;
}

export async function quote(inputMint: string, outputMint: string, amount: bigint, slippageBps: number): Promise<Quote> {
  const url = new URL(`${config.JUPITER_API_BASE}/quote`);
  url.searchParams.set("inputMint", inputMint);
  url.searchParams.set("outputMint", outputMint);
  url.searchParams.set("amount", amount.toString());
  url.searchParams.set("slippageBps", String(slippageBps));
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) throw new Error(`Jupiter quote ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as Quote;
}

/** Bangun tx swap dari quote, tanda tangan LOKAL, kirim, dan konfirmasi. */
export async function swap(q: Quote, signer: Keypair, conn: Connection): Promise<string> {
  const res = await fetch(`${config.JUPITER_API_BASE}/swap`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      quoteResponse: q,
      userPublicKey: signer.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      prioritizationFeeLamports: "auto",
    }),
  });
  if (!res.ok) throw new Error(`Jupiter swap ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const { swapTransaction } = (await res.json()) as { swapTransaction: string };

  const tx = VersionedTransaction.deserialize(Buffer.from(swapTransaction, "base64"));
  tx.sign([signer]);
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 3 });
  const bh = await conn.getLatestBlockhash("confirmed");
  const conf = await conn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
  if (conf.value.err) throw new Error(`swap failed on-chain: ${JSON.stringify(conf.value.err)}`);
  log.info("swap terkonfirmasi", { sig });
  return sig;
}
