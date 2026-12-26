import { Redis } from "ioredis";
import { env } from "../env.js";
import { logger } from "./logger.js";

/** Null when REDIS_URL isn't set. */
export const redis = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      commandTimeout: 2_000,
      retryStrategy: (n) => Math.min(n * 200, 5_000),
    })
  : null;
redis?.on("error", (err) => logger.error({ err }, "redis error"));

const CATALOG = "cache:catalog";
const TTL_SECONDS = 60;

/**
 * Cache-aside for public catalog reads. All entries live in one hash, so a single
 * DEL clears them. If Redis is down the site still works, just slower.
 */
export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!redis) return load();
  try {
    const hit = await redis.hget(CATALOG, key);
    if (hit) return JSON.parse(hit) as T;
  } catch (err) {
    logger.warn({ err }, "cache read failed");
  }
  const value = await load();
  redis
    .multi()
    .hset(CATALOG, key, JSON.stringify(value))
    .expire(CATALOG, TTL_SECONDS, "NX")
    .exec()
    .catch((err: unknown) => logger.warn({ err }, "cache write failed"));
  return value;
}

export async function clearCatalogCache() {
  await redis?.del(CATALOG).catch((err: unknown) => logger.warn({ err }, "cache clear failed"));
}
