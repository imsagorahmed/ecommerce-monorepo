import type { NextFunction, Request, RequestHandler, Response } from "express";
import { Router } from "express";
import { CSRF_COOKIE, CSRF_HEADER, type PageMeta, type Role } from "@repo/shared";
import type { z } from "zod";
import { env } from "../env.js";
import { safeEqual } from "./crypto.js";
import { AppError, validationError } from "./errors.js";
import { type AuthUser, requireAuth, requireRole } from "./auth.js";
import { limits } from "./rate-limit.js";

type Access = "public" | "user" | readonly Role[];
type Schema = z.ZodType | undefined;
type Out<S extends Schema> = S extends z.ZodType ? z.output<S> : undefined;

export interface Ctx<A extends Access, P extends Schema, Q extends Schema, B extends Schema> {
  req: Request;
  res: Response;
  user: A extends "public" ? null : AuthUser;
  params: Out<P>;
  query: Out<Q>;
  body: Out<B>;
}
export interface RouteDef<A extends Access, P extends Schema, Q extends Schema, B extends Schema> {
  method: "get" | "post" | "put" | "patch" | "delete";
  path: string;
  tag: string;
  summary: string;
  access: A;
  /** The endpoint acts on the refresh cookie, so it needs CSRF protection. */
  cookieAuth?: boolean;
  limit?: keyof typeof limits;
  params?: P;
  query?: Q;
  body?: B;
  /** Name of the response type in @repo/shared, shown in the docs. */
  returns?: string;
  status?: number;
  handler: (ctx: Ctx<A, P, Q, B>) => Promise<unknown>;
}

export const router = Router();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const routeRegistry: RouteDef<any, any, any, any>[] = [];

export class Paged<T> {
  constructor(
    readonly data: T[],
    readonly meta: PageMeta,
  ) {}
}
export const paged = <T>(data: T[], total: number, q: { page: number; pageSize: number }) =>
  new Paged(data, { page: q.page, pageSize: q.pageSize, total, totalPages: Math.ceil(total / q.pageSize) });

/** Browsers always send Origin on writes. A foreign origin is refused before anything runs. */
export const originGuard: RequestHandler = (req, _res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  if (origin && !env.allowedOrigins.has(origin)) throw new AppError(403, "CSRF_FAILED", "Request blocked.");
  next();
};

/** Double-submit check plus a mandatory trusted Origin, for cookie-authenticated endpoints. */
const csrfGuard: RequestHandler = (req, _res, next) => {
  const cookie = req.cookies?.[CSRF_COOKIE] as unknown;
  const header = req.get(CSRF_HEADER);
  const ok = req.get("origin") && typeof cookie === "string" && header && safeEqual(cookie, header);
  if (!ok) throw new AppError(403, "CSRF_FAILED", "Request blocked. Reload the page and try again.");
  next();
};

function parse(schema: z.ZodType | undefined, value: unknown) {
  if (!schema) return undefined;
  const r = schema.safeParse(value);
  if (!r.success) throw validationError(r.error);
  return r.data;
}

/**
 * Declares an endpoint once. The same definition drives access control, rate limits,
 * validation and the OpenAPI docs, so none of them can be forgotten or drift apart.
 */
export function route<
  const A extends Access,
  P extends Schema = undefined,
  Q extends Schema = undefined,
  B extends Schema = undefined,
>(def: RouteDef<A, P, Q, B>) {
  routeRegistry.push(def);
  const chain: RequestHandler[] = [];
  if (def.limit) chain.push(limits[def.limit]);
  if (def.cookieAuth) chain.push(csrfGuard);
  if (def.access !== "public") chain.push(requireAuth);
  if (Array.isArray(def.access)) chain.push(requireRole(...(def.access as Role[])));

  const run = async (req: Request, res: Response, _next: NextFunction) => {
    const result = await def.handler({
      req,
      res,
      user: (def.access === "public" ? null : req.user) as Ctx<A, P, Q, B>["user"],
      params: parse(def.params, req.params) as Out<P>,
      query: parse(def.query, req.query) as Out<Q>,
      body: parse(def.body, req.body ?? {}) as Out<B>,
    });
    if (def.access !== "public") res.set("Cache-Control", "no-store");
    if (result === undefined) return void res.status(204).end();
    res.status(def.status ?? 200).json(result instanceof Paged ? { data: result.data, meta: result.meta } : { data: result });
  };
  router[def.method](def.path, ...chain, run);
}
