/**
 * Tes program ekaria_ledger. Dijalankan lewat `anchor test`
 * (localnet otomatis, IDL dari target/idl).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as anchor from "@coral-xyz/anchor";
import { readFileSync } from "node:fs";

const provider = anchor.AnchorProvider.env();
anchor.setProvider(provider);
const idl = JSON.parse(readFileSync("target/idl/ekaria_ledger.json", "utf8"));
const program = new anchor.Program(idl, provider) as any;
const authority = provider.wallet.publicKey;
const [agentPda] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("agent"), authority.toBuffer()], program.programId);
const mint = anchor.web3.Keypair.generate().publicKey;
const hash = Array.from({ length: 32 }, (_, i) => i);

test("init_agent", async () => {
  await program.methods.initAgent(0).accounts({ authority }).rpc();
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.commitCount.toNumber(), 0);
});

test("commit lalu attest", async () => {
  await program.methods.commitDecision(new anchor.BN(0), hash, 0, mint).accounts({ authority }).rpc();
  await program.methods
    .attestOutcome(new anchor.BN(0), new Array(64).fill(0), new anchor.BN(1), new anchor.BN(2), new anchor.BN(3), 100)
    .accounts({ authority })
    .rpc();
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.commitCount.toNumber(), 1);
  assert.equal(a.attestCount.toNumber(), 1);
});

test("attest dua kali ditolak", async () => {
  await assert.rejects(
    program.methods
      .attestOutcome(new anchor.BN(0), new Array(64).fill(0), new anchor.BN(1), new anchor.BN(2), new anchor.BN(3), 0)
      .accounts({ authority })
      .rpc(),
  );
});

test("seq melompat ditolak", async () => {
  await assert.rejects(program.methods.commitDecision(new anchor.BN(5), hash, 0, mint).accounts({ authority }).rpc());
});

test("attest tanpa commit ditolak", async () => {
  await assert.rejects(
    program.methods
      .attestOutcome(new anchor.BN(1), new Array(64).fill(0), new anchor.BN(1), new anchor.BN(2), new anchor.BN(3), 0)
      .accounts({ authority })
      .rpc(),
  );
});

test("update_health + rescue", async () => {
  await program.methods.updateHealth(mint, 82, hash).accounts({ authority }).rpc();
  await program.methods.recordRescue(new anchor.BN(0), mint, new anchor.BN(100), new anchor.BN(50), new anchor.BN(7)).accounts({ authority }).rpc();
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.rescueCount.toNumber(), 1);
});
