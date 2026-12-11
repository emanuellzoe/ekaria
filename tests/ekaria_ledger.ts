/**
 * Tes program ekaria_ledger v2. Dijalankan lewat `anchor test`
 * (localnet otomatis, IDL dari target/idl).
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

// Wallet penyerang dengan agent miliknya sendiri.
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

test("init_agent dua kali ditolak", async () => {
  await assert.rejects(program.methods.initAgent(0).accounts({ authority }).rpc());
});

test("commit menghasilkan rantai hash yang bisa dihitung ulang", async () => {
  let head = Buffer.alloc(32);
  for (let seq = 0; seq < 3; seq++) {
    await program.methods.commitDecision(new BN(seq), h(seq), 0, mint).accounts({ authority }).rpc();
    head = sha(head, u64(seq), Buffer.from(h(seq)));
  }
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.commitCount.toNumber(), 3);
  assert.deepEqual(Buffer.from(a.head), head);
});

test("commit tidak membuat akun baru (tanpa rent)", async () => {
  const before = await provider.connection.getBalance(authority);
  await program.methods.commitDecision(new BN(3), h(3), 1, mint).accounts({ authority }).rpc();
  const spent = before - (await provider.connection.getBalance(authority));
  assert.ok(spent <= 10_000, `biaya commit ${spent} lamports`);
});

test("seq melompat atau mundur ditolak", async () => {
  await assert.rejects(program.methods.commitDecision(new BN(9), h(0), 0, mint).accounts({ authority }).rpc());
  await assert.rejects(program.methods.commitDecision(new BN(0), h(0), 0, mint).accounts({ authority }).rpc());
});

test("mode tidak valid ditolak", async () => {
  await assert.rejects(program.methods.commitDecision(new BN(4), h(4), 3, mint).accounts({ authority }).rpc());
});

test("attest: sekali per keputusan, harus sudah di-commit, tidak boleh mundur", async () => {
  await attest(1);
  await assert.rejects(attest(1), /AlreadyAttested/);
  await assert.rejects(attest(0), /AlreadyAttested/);
  await assert.rejects(attest(4), /NotCommitted/);
  await attest(3);
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.attestCount.toNumber(), 2);
  assert.equal(a.nextAttestSeq.toNumber(), 4);
});

test("wallet lain tidak bisa menulis ke agent ini", async () => {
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

test("update_health: per agent, tidak bisa diserobot agent lain", async () => {
  // Penyerang menulis skor untuk mint yang sama lebih dulu, di akunnya sendiri.
  await program.methods.initAgent(2).accounts({ authority: attacker.publicKey }).signers([attacker]).rpc();
  await program.methods.updateHealth(mint, 1, h(9)).accounts({ authority: attacker.publicKey }).signers([attacker]).rpc();
  // Agent asli tetap bisa menulis skornya sendiri.
  await program.methods.updateHealth(mint, 82, h(1)).accounts({ authority }).rpc();
  await program.methods.updateHealth(mint, 75, h(2)).accounts({ authority }).rpc();
  const ours = await program.account.healthScore.fetch(pda(Buffer.from("health"), agentPda.toBuffer(), mint.toBuffer()));
  assert.equal(ours.score, 75);
  await assert.rejects(program.methods.updateHealth(mint, 101, h(1)).accounts({ authority }).rpc());
});

test("rescue: urutan, jenis exit, dan finalisasi terlalu cepat ditolak", async () => {
  await program.methods.recordRescue(new BN(0), mint, new BN(100), new BN(50), new BN(7), 0).accounts({ authority }).rpc();
  await program.methods.recordRescue(new BN(1), mint, new BN(50), new BN(50), new BN(6), 1).accounts({ authority }).rpc();
  await assert.rejects(program.methods.recordRescue(new BN(2), mint, new BN(1), new BN(1), new BN(1), 9).accounts({ authority }).rpc());
  await assert.rejects(program.methods.recordRescue(new BN(5), mint, new BN(1), new BN(1), new BN(1), 0).accounts({ authority }).rpc());
  await assert.rejects(program.methods.finalizeRescue(new BN(0), new BN(1)).accounts({ authority }).rpc(), /TooEarly/);
  const a = await program.account.agent.fetch(agentPda);
  assert.equal(a.rescueCount.toNumber(), 2);
});

test("halt memblokir commit, tapi exit tetap bisa dicatat", async () => {
  await program.methods.setStatus(1).accounts({ authority }).rpc();
  await assert.rejects(program.methods.commitDecision(new BN(4), h(4), 0, mint).accounts({ authority }).rpc(), /AgentHalted/);
  await program.methods.recordRescue(new BN(2), mint, new BN(1), new BN(1), new BN(1), 1).accounts({ authority }).rpc();
  await program.methods.setStatus(0).accounts({ authority }).rpc();
  await program.methods.commitDecision(new BN(4), h(4), 2, mint).accounts({ authority }).rpc();
});
