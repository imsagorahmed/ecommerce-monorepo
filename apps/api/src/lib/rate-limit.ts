import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { env } from "../env.js";
import { safeEqual } from "./crypto.js";
import { AppError } from "./errors.js";
import { redis } from "./redis.js";

export const fromWebsite = (req: Request) => {
  const s = req.get("x-proxy-secret");
  return s !== undefined && safeEqual(s, env.PROXY_SECRET);
};
/**
 * Visitors reach the API through the website, which forwards their address along with a
 * shared secret. Without the secret the forwarded address is ignored, so it can't be faked.
 */
function clientIp(req: Request) {
  const forwarded = fromWebsite(req) ? req.get("x-client-ip") : undefined;
  return ipKeyGenerator(forwarded || req.ip || "unknown");
}

function limiter(name: string, max: number, minutes: number) {
  return rateLimit({
    windowMs: minutes * 60_000,
    limit: max,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    identifier: name,
    // The website's own page rendering has no visitor address and isn't limited.
    skip: (req) => !env.RATE_LIMIT_ENABLED || (fromWebsite(req) && !req.get("x-client-ip")),
    keyGenerator: clientIp,
    // If Redis is unreachable, requests pass. Sign-in lockouts live in PostgreSQL and still apply.
    passOnStoreError: true,
    ...(redis && {
      store: new RedisStore({
        prefix: `rl:${name}:`,
        sendCommand: (cmd: string, ...args: string[]) => redis!.call(cmd, ...args) as Promise<RedisReply>,
      }),
    }),
    handler: (_req, _res, next) =>
      next(new AppError(429, "RATE_LIMITED", "Too many requests. Wait a few minutes and try again.")),
  });
}

export const limits = {
  global: limiter("global", 300, 1),
  /** Password checks and anything that sends email. */
  auth: limiter("auth", 20, 15),
  refresh: limiter("refresh", 60, 5),
  checkout: limiter("checkout", 10, 10),
  write: limiter("write", 30, 10),
};
