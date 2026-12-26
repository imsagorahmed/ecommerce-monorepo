import { createApp } from "./app.js";
import { env } from "./env.js";
import { cleanUp } from "./lib/clean-up.js";
import { assertUtc, db } from "./lib/db.js";
import { logger } from "./lib/logger.js";
import { redis } from "./lib/redis.js";

await assertUtc().catch((err: unknown) => {
  logger.fatal({ err }, "database check failed");
  process.exit(1);
});
const server = createApp().listen(env.PORT, () => logger.info({ port: env.PORT }, "API listening"));

const runCleanUp = () => void cleanUp().catch((err: unknown) => logger.error({ err }, "clean-up failed"));
runCleanUp();
const timer = setInterval(runCleanUp, 6 * 3_600_000);

let stopping = false;
function shutdown(reason: string, code = 0) {
  if (stopping) return;
  stopping = true;
  logger.info({ reason }, "shutting down");
  clearInterval(timer);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(async () => {
    await Promise.allSettled([db.$disconnect(), redis?.quit()]);
    process.exit(code);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (err) => logger.error({ err }, "unhandled rejection"));
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "uncaught exception");
  shutdown("uncaughtException", 1);
});
