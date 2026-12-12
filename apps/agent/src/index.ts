import { Agent } from "./agent.js";
import { startApi } from "./api/server.js";
import { config } from "./config.js";
import { logger } from "./log.js";

const log = logger("main");

async function main() {
  const agent = new Agent();
  await agent.init();
  await startApi(agent);
  log.info(`API listening on :${config.API_PORT}`);
  if (process.env.AUTOSTART !== "0") agent.start();

  const shutdown = () => {
    log.info("shutdown");
    agent.stop();
    agent.shield.stop();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((e) => {
  log.error("fatal", String(e?.stack ?? e));
  process.exit(1);
});
