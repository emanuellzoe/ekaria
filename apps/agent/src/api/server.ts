import Fastify from "fastify";
import cors from "@fastify/cors";
import { timingSafeEqual } from "node:crypto";
import { config } from "../config.js";
import { store } from "../db/store.js";
import type { Agent } from "../agent.js";

const ATTRIBUTION = "Data by Coingecko API";

function authorized(header: string | undefined): boolean {
  const token = process.env.OPERATOR_TOKEN ?? "";
  if (!token || !header) return false;
  const a = Buffer.from(header.replace(/^Bearer\s+/i, ""));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Clamp a query-string number: NaN, negatives (SQLite reads LIMIT -1 as "no limit") and huge values. */
function clampInt(v: string | undefined, def: number, min: number, max: number): number {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : def;
}

export async function startApi(agent: Agent) {
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });
  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("x-data-attribution", ATTRIBUTION);
    return payload;
  });

  // ---- operator (butuh OPERATOR_TOKEN) ----
  app.addHook("preHandler", async (req, reply) => {
    // Match on the routed path, not the raw URL, so encodings or odd slashes can't slip past the check.
    if (req.routeOptions.url?.startsWith("/control/") && !authorized(req.headers.authorization)) {
      return reply.code(401).send({ error: "unauthorized" });
    }
  });

  // ---- publik (read-only) ----
  app.get("/status", async () => ({ ...agent.status(), attribution: ATTRIBUTION }));
  app.get("/equity", async () => store.equitySeries());

  app.get<{ Querystring: { limit?: string; before?: string } }>("/decisions", async (req) =>
    store.decisions(
      clampInt(req.query.limit, 50, 1, 200),
      req.query.before !== undefined ? clampInt(req.query.before, Number.MAX_SAFE_INTEGER, 0, Number.MAX_SAFE_INTEGER) : undefined,
    ),
  );
  app.get<{ Params: { seq: string } }>("/decisions/:seq", async (req, reply) => {
    const d = store.decision(Number(req.params.seq));
    return d ?? reply.code(404).send({ error: "not found" });
  });

  app.get<{ Querystring: { q?: string; limit?: string } }>("/health", async (req) =>
    store.searchHealth((req.query.q ?? "").slice(0, 100), clampInt(req.query.limit, 50, 1, 500)),
  );
  app.get<{ Params: { mint: string } }>("/health/:mint", async (req, reply) => {
    const h = store.health(req.params.mint);
    return h ?? reply.code(404).send({ error: "not scored yet" });
  });

  app.get("/rescues", async () => store.rescues());
  app.get("/stats", async () => ({
    ...store.countDecisions(),
    tokensScored: store.countHealth(),
    rescues: store.rescues(1000).length,
  }));

  app.post("/control/start", async () => {
    agent.start();
    return { ok: true };
  });
  app.post("/control/stop", async () => {
    agent.stop();
    return { ok: true };
  });
  app.post("/control/kill", async () => {
    await agent.kill();
    return { ok: true };
  });

  await app.listen({ port: config.API_PORT, host: config.API_HOST });
  return app;
}
