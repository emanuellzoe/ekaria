import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { Decision, HealthResult, Outcome, RescueEvent } from "@ekaria/shared";
import { config } from "../config.js";

mkdirSync(dirname(config.DB_PATH), { recursive: true });
const db = new DatabaseSync(config.DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS decisions (
    seq INTEGER PRIMARY KEY,
    json TEXT NOT NULL,
    hash TEXT NOT NULL,
    commit_sig TEXT,
    status TEXT NOT NULL DEFAULT 'committed',
    outcome_json TEXT,
    attest_sig TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS health (
    mint TEXT PRIMARY KEY,
    pool TEXT NOT NULL,
    name TEXT,
    score INTEGER NOT NULL,
    reason TEXT NOT NULL,
    factors_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    onchain_sig TEXT
  );
  CREATE TABLE IF NOT EXISTS rescues (
    seq INTEGER PRIMARY KEY,
    json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS equity (
    t INTEGER PRIMARY KEY,
    equity_usd REAL NOT NULL
  );
  CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS blacklist (mint TEXT PRIMARY KEY, reason TEXT NOT NULL, created_at INTEGER NOT NULL);
`);

export const store = {
  saveDecision(d: Decision, hash: string, commitSig: string | null) {
    db.prepare(
      `INSERT OR REPLACE INTO decisions (seq, json, hash, commit_sig, status, created_at) VALUES (?, ?, ?, ?, 'committed', ?)`,
    ).run(d.seq, JSON.stringify(d), hash, commitSig, d.timestamp);
  },
  attest(seq: number, o: Outcome, attestSig: string | null) {
    db.prepare(`UPDATE decisions SET status = 'attested', outcome_json = ?, attest_sig = ? WHERE seq = ?`).run(
      JSON.stringify(o),
      attestSig,
      seq,
    );
  },
  decisions(limit = 50, before?: number) {
    const rows = before
      ? db.prepare(`SELECT * FROM decisions WHERE seq < ? ORDER BY seq DESC LIMIT ?`).all(before, limit)
      : db.prepare(`SELECT * FROM decisions ORDER BY seq DESC LIMIT ?`).all(limit);
    return rows.map(rowToDecision);
  },
  decision(seq: number) {
    const r = db.prepare(`SELECT * FROM decisions WHERE seq = ?`).get(seq);
    return r ? rowToDecision(r) : null;
  },
  countDecisions() {
    return (db.prepare(`SELECT COUNT(*) AS n, SUM(status = 'attested') AS a FROM decisions`).get() as { n: number; a: number | null });
  },

  upsertHealth(h: HealthResult, name: string, onchainSig: string | null = null) {
    db.prepare(
      `INSERT INTO health (mint, pool, name, score, reason, factors_json, updated_at, onchain_sig)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(mint) DO UPDATE SET pool=excluded.pool, name=excluded.name, score=excluded.score,
         reason=excluded.reason, factors_json=excluded.factors_json, updated_at=excluded.updated_at,
         onchain_sig=COALESCE(excluded.onchain_sig, health.onchain_sig)`,
    ).run(h.mint, h.pool, name, h.score, h.reason, JSON.stringify(h.factors), h.updatedAt, onchainSig);
  },
  health(mint: string) {
    return db.prepare(`SELECT * FROM health WHERE mint = ?`).get(mint) ?? null;
  },
  searchHealth(q: string, limit = 50) {
    const like = `%${q}%`;
    return db.prepare(`SELECT * FROM health WHERE name LIKE ? OR mint LIKE ? ORDER BY score DESC LIMIT ?`).all(like, like, limit);
  },
  countHealth() {
    return (db.prepare(`SELECT COUNT(*) AS n FROM health`).get() as { n: number }).n;
  },

  saveRescue(r: RescueEvent) {
    db.prepare(`INSERT OR REPLACE INTO rescues (seq, json, created_at) VALUES (?, ?, ?)`).run(r.seq, JSON.stringify(r), r.timestamp);
  },
  rescues(limit = 50): RescueEvent[] {
    return db.prepare(`SELECT json FROM rescues ORDER BY seq DESC LIMIT ?`).all(limit).map((r) => JSON.parse((r as { json: string }).json));
  },

  recordEquity(equityUsd: number) {
    db.prepare(`INSERT OR REPLACE INTO equity (t, equity_usd) VALUES (?, ?)`).run(Date.now(), equityUsd);
  },
  equitySeries(limit = 500) {
    return db.prepare(`SELECT t, equity_usd FROM equity ORDER BY t DESC LIMIT ?`).all(limit).reverse();
  },

  blacklist(mint: string, reason: string) {
    db.prepare(`INSERT OR IGNORE INTO blacklist (mint, reason, created_at) VALUES (?, ?, ?)`).run(mint, reason, Date.now());
  },
  blacklisted(): Set<string> {
    return new Set(db.prepare(`SELECT mint FROM blacklist`).all().map((r) => (r as { mint: string }).mint));
  },

  get(k: string): string | null {
    const r = db.prepare(`SELECT v FROM kv WHERE k = ?`).get(k) as { v: string } | undefined;
    return r?.v ?? null;
  },
  set(k: string, v: string) {
    db.prepare(`INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)`).run(k, v);
  },
};

function rowToDecision(r: unknown) {
  const x = r as Record<string, string | number | null>;
  return {
    seq: x.seq as number,
    decision: JSON.parse(x.json as string) as Decision,
    hash: x.hash as string,
    commitSig: x.commit_sig as string | null,
    status: x.status as "committed" | "attested",
    outcome: x.outcome_json ? (JSON.parse(x.outcome_json as string) as Outcome) : null,
    attestSig: x.attest_sig as string | null,
  };
}
