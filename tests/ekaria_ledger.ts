/**
 * Tests for the ekaria_ledger v2 program. Run with `anchor test`
 * (local validator started automatically, IDL from target/idl).
 */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as anchor from "@coral-xyz/anchor";
import { readFileSync } from "node:fs";

const provider = anchor.AnchorProvider.env();
anchor.setProvider(provider);
const idl = JSON.parse(readFileSync("target/idl/ekaria_ledger.json", "utf8"));
const program = new anchor.Program(idl, provider) as any;
const { PublicKey, Keypair, LAMPORTS_PER_SOL } = anchor.web3;
const BN = anchor.BN;

const authority = provider.wallet.publicKey;
const pda = (...seeds: Buffer[]) => PublicKey.findProgramAddressSync(seeds, program.programId)[0];
const agentPda = pda(Buffer.from("agent"), authority.toBuffer());
const mint = Keypair.generate().publicKey;
const h = (n: number) => Array.from({ length: 32 }, (_, i) => (i + n) % 256);
const u64 = (n: number) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
const sha = (...parts: Buffer[]) => createHash("sha256").update(Buffer.concat(parts)).digest();
const attest = (seq: number, who = authority, signers: anchor.web3.Keypair[] = []) =>
  program.methods
    .attestOutcome(new BN(seq), new Array(64).fill(0), new BN(1), new BN(2), new BN(3), 100)
    .accounts({ authority: who })
    .signers(signers)
    .rpc();

// Attacker wallet with its own agent.
const attacker = Keypair.generate();
before(async () => {
  const sig = await provider.connection.requestAirdrop(attacker.publicKey, 2 * LAMPORTS_PER_SOL);
  await provider.connection.confirmTransaction(sig, "confirmed");
});

test("init_agent", async () => {
  await program.methods.initAgent(0).accounts({ authority }).rpc();
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.commitCount.toNumber(), 0);
  assert.deepEqual(Buffer.from(a.head), Buffer.alloc(32));
});

test("init_agent twice is rejected", async () => {
  await assert.rejects(program.methods.initAgent(0).accounts({ authority }).rpc());
});

test("commit builds a hash chain that can be recomputed", async () => {
  let head = Buffer.alloc(32);
  for (let seq = 0; seq < 3; seq++) {
    await program.methods.commitDecision(new BN(seq), h(seq), 0, mint).accounts({ authority }).rpc();
    head = sha(head, u64(seq), Buffer.from(h(seq)));
  }
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.commitCount.toNumber(), 3);
  assert.deepEqual(Buffer.from(a.head), head);
});

test("commit creates no new account (no rent)", async () => {
  const before = await provider.connection.getBalance(authority);
  await program.methods.commitDecision(new BN(3), h(3), 1, mint).accounts({ authority }).rpc();
  const spent = before - (await provider.connection.getBalance(authority));
  assert.ok(spent <= 10_000, `commit cost ${spent} lamports`);
});

test("a skipped or repeated seq is rejected", async () => {
  await assert.rejects(program.methods.commitDecision(new BN(9), h(0), 0, mint).accounts({ authority }).rpc());
  await assert.rejects(program.methods.commitDecision(new BN(0), h(0), 0, mint).accounts({ authority }).rpc());
});

test("an invalid mode is rejected", async () => {
  await assert.rejects(program.methods.commitDecision(new BN(4), h(4), 3, mint).accounts({ authority }).rpc());
});

test("attest: once per decision, only after commit, never backwards", async () => {
  await attest(1);
  await assert.rejects(attest(1), /AlreadyAttested/);
  await assert.rejects(attest(0), /AlreadyAttested/);
  await assert.rejects(attest(4), /NotCommitted/);
  await attest(3);
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.attestCount.toNumber(), 2);
  assert.equal(a.nextAttestSeq.toNumber(), 4);
});

test("another wallet cannot write to this agent", async () => {
  const forged = program.methods
    .commitDecision(new BN(4), h(4), 0, mint)
    .accountsPartial({ agent: agentPda, authority: attacker.publicKey })
    .signers([attacker])
    .rpc();
  await assert.rejects(forged);
  const halt = program.methods
    .setStatus(1)
    .accountsPartial({ agent: agentPda, authority: attacker.publicKey })
    .signers([attacker])
    .rpc();
  await assert.rejects(halt);
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.status, 0);
  assert.equal(a.commitCount.toNumber(), 4);
});

test("update_health: scoped per agent, cannot be squatted by another agent", async () => {
  // The attacker writes a score for the same mint first, under its own agent.
  await program.methods.initAgent(2).accounts({ authority: attacker.publicKey }).signers([attacker]).rpc();
  await program.methods.updateHealth(mint, 1, h(9)).accounts({ authority: attacker.publicKey }).signers([attacker]).rpc();
  // The real agent can still write its own score.
  await program.methods.updateHealth(mint, 82, h(1)).accounts({ authority }).rpc();
  await program.methods.updateHealth(mint, 75, h(2)).accounts({ authority }).rpc();
  const ours = await program.account.healthScore.fetch(pda(Buffer.from("health"), agentPda.toBuffer(), mint.toBuffer()));
  assert.equal(ours.score, 75);
  await assert.rejects(program.methods.updateHealth(mint, 101, h(1)).accounts({ authority }).rpc());
});

test("rescue: wrong order, invalid exit kind and early finalize are rejected", async () => {
  await program.methods.recordRescue(new BN(0), mint, new BN(100), new BN(50), new BN(7), 0).accounts({ authority }).rpc();
  await program.methods.recordRescue(new BN(1), mint, new BN(50), new BN(50), new BN(6), 1).accounts({ authority }).rpc();
  await assert.rejects(program.methods.recordRescue(new BN(2), mint, new BN(1), new BN(1), new BN(1), 9).accounts({ authority }).rpc());
  await assert.rejects(program.methods.recordRescue(new BN(5), mint, new BN(1), new BN(1), new BN(1), 0).accounts({ authority }).rpc());
  await assert.rejects(program.methods.finalizeRescue(new BN(0), new BN(1)).accounts({ authority }).rpc(), /TooEarly/);
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.rescueCount.toNumber(), 2);
});

test("halt blocks commits, but exits can still be recorded", async () => {
  await program.methods.setStatus(1).accounts({ authority }).rpc();
  await assert.rejects(program.methods.commitDecision(new BN(4), h(4), 0, mint).accounts({ authority }).rpc(), /AgentHalted/);
  await program.methods.recordRescue(new BN(2), mint, new BN(1), new BN(1), new BN(1), 1).accounts({ authority }).rpc();
  await program.methods.setStatus(0).accounts({ authority }).rpc();
  await program.methods.commitDecision(new BN(4), h(4), 2, mint).accounts({ authority }).rpc();
});
