import { randomUUID } from "node:crypto";
import { API_PREFIX, type ApiErrorBody } from "@repo/shared";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import { env } from "./env.js";
import { db } from "./lib/db.js";
import { AppError, forbidden, notFound } from "./lib/errors.js";
import { originGuard, router } from "./lib/http.js";
import { logger } from "./lib/logger.js";
import { openApiDocument } from "./lib/openapi.js";
import { fromWebsite, limits } from "./lib/rate-limit.js";
import { redis } from "./lib/redis.js";
import "./modules/auth.js";
import "./modules/catalog.js";
import "./modules/cart.js";
import "./modules/orders.js";
import "./modules/admin.js";

const onError: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) return next(err);
  let e: AppError;
  if (err instanceof AppError) e = err;
  else {
    const type = (err as { type?: string } | null)?.type;
    if (type === "entity.too.large") e = new AppError(413, "PAYLOAD_TOO_LARGE", "That request is too large.");
    else if (type?.startsWith("entity.") || type === "encoding.unsupported" || err instanceof URIError)
      e = new AppError(400, "VALIDATION_ERROR", "The request couldn't be read.");
    else {
      req.log.error({ err }, "unhandled error");
      e = new AppError(500, "INTERNAL_ERROR", "Something went wrong on our side. Try again in a moment.");
    }
  }
  const body: ApiErrorBody = {
    error: { code: e.code, message: e.message, ...e.extra, requestId: String(req.id) },
  };
  res.set("Cache-Control", "no-store").status(e.status).json(body);
};

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.set("query parser", "simple"); // no nested objects from query strings

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const given = req.headers["x-request-id"];
        const id = typeof given === "string" && /^[\w-]{8,64}$/.test(given) ? given : randomUUID();
        res.setHeader("x-request-id", id);
        return id;
      },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
      autoLogging: { ignore: (req) => req.url?.startsWith("/health") ?? false },
    }),
  );
  app.use(helmet({ hsts: { maxAge: 63_072_000, includeSubDomains: true }, crossOriginResourcePolicy: { policy: "same-site" } }));
  app.use(
    cors({
      origin: (origin, cb) => cb(null, origin !== undefined && env.allowedOrigins.has(origin)),
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["authorization", "content-type", "x-csrf-token", "x-request-id"],
      exposedHeaders: ["x-request-id", "ratelimit", "retry-after"],
      maxAge: 600,
    }),
  );

  app.get("/health", (_req, res) => void res.json({ status: "ok" }));
  app.get("/health/ready", async (_req, res) => {
    const check = (p: Promise<unknown>) => p.then(() => "ok", () => "down");
    const [database, cache] = await Promise.all([check(db.$queryRaw`SELECT 1`), redis ? check(redis.ping()) : "not set up"]);
    res.status(database === "ok" ? 200 : 503).json({ database, cache });
  });

  if (env.API_DOCS_ENABLED) {
    const doc = openApiDocument();
    app.get("/api/docs.json", (_req, res) => void res.json(doc));
    app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(doc));
  }

  if (env.REQUIRE_PROXY_SECRET)
    app.use(API_PREFIX, (req, _res, next) => {
      if (!fromWebsite(req)) throw forbidden();
      next();
    });
  app.use(API_PREFIX, limits.global, originGuard, express.json({ limit: "100kb" }), cookieParser(), router);
  app.use(() => {
    throw notFound("Page");
  });
  app.use(onError);
  return app;
}
