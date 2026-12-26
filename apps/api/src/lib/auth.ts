import type { RequestHandler } from "express";
import type { Role } from "@repo/shared";
import { jwtVerify, SignJWT } from "jose";
import { env } from "../env.js";
import { db } from "./db.js";
import { AppError, forbidden, unauthenticated } from "./errors.js";
import { logger } from "./logger.js";
import { redis } from "./redis.js";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** The tokenFamily of the sign-in this request belongs to. */
  sessionId: string;
}
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const ISSUER = "shop-api";
const AUDIENCE = "shop-web";

export const signAccessToken = (u: { id: string; role: Role; tokenVersion: number }, sessionId: string) =>
  new SignJWT({ role: u.role, sid: sessionId, ver: u.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(u.id)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${env.ACCESS_TOKEN_MINUTES}m`)
    .sign(key);

const denyKey = (sessionId: string) => `denied-session:${sessionId}`;
/** Makes a signed-out session's access token useless right away instead of after 15 minutes. */
export async function denySession(sessionId: string) {
  await redis
    ?.set(denyKey(sessionId), "1", "EX", env.ACCESS_TOKEN_MINUTES * 60)
    .catch((err: unknown) => logger.error({ err }, "could not deny session"));
}
/** The database knows too: a session whose refresh tokens are all revoked is over. */
const isOver = async (tokenFamily: string) =>
  (await db.refreshToken.findFirst({ where: { tokenFamily, revokedAt: null }, select: { id: true } })) === null;
const isDenied = async (sessionId: string) => {
  if (!redis) return isOver(sessionId);
  return redis.exists(denyKey(sessionId)).then(
    (n) => n === 1,
    () => isOver(sessionId),
  );
};

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(req.get("authorization") ?? "")?.[1];
  if (!token) throw unauthenticated();
  const claims = await jwtVerify(token, key, { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE }).then(
    (r) => r.payload,
    () => null,
  );
  if (!claims?.sub || typeof claims.sid !== "string") throw unauthenticated();

  // Role and status come from the database, so a demotion or block applies immediately.
  const [user, denied] = await Promise.all([
    db.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, name: true, email: true, role: true, tokenVersion: true, blockedAt: true },
    }),
    isDenied(claims.sid),
  ]);
  if (!user || denied || user.tokenVersion !== claims.ver) throw unauthenticated();
  if (user.blockedAt) throw new AppError(403, "ACCOUNT_BLOCKED", "This account has been blocked. Contact support.");
  req.user = { id: user.id, name: user.name, email: user.email, role: user.role, sessionId: claims.sid };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw unauthenticated();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
