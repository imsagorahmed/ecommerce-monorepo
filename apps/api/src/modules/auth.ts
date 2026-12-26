import type { CookieOptions, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import {
  API_PREFIX,
  CSRF_COOKIE,
  CSRF_HEADER,
  type DeviceSessionDto,
  type SessionDto,
  changePasswordSchema,
  emailOnlySchema,
  idParams,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from "@repo/shared";
import { env } from "../env.js";
import type { User } from "../generated/prisma/client.js";
import { audit, securityAlert } from "../lib/audit.js";
import { denySession, signAccessToken } from "../lib/auth.js";
import { csrfFor, hashPassword, randomToken, safeEqual, sha256, verifyPassword } from "../lib/crypto.js";
import { type Tx, db, isUniqueViolation } from "../lib/db.js";
import { AppError, notFound } from "../lib/errors.js";
import { route } from "../lib/http.js";
import { mailer } from "../lib/mailer.js";

const REFRESH_COOKIE = "refresh_token";
const REFRESH_PATH = `${API_PREFIX}/auth`;
const DAY = 86_400_000;
const tag = "Auth";

// ---------- cookies & sessions ----------
const cookieBase: CookieOptions = { secure: env.cookieSecure, sameSite: "strict" };

function setSessionCookies(res: Response, refreshToken: string, family: string) {
  const maxAge = env.REFRESH_TOKEN_DAYS * DAY;
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookieBase, httpOnly: true, path: REFRESH_PATH, maxAge });
  // Readable by our own pages only; echoed back in a header to prove the request came from them.
  res.cookie(CSRF_COOKIE, csrfFor(family), { ...cookieBase, path: "/", maxAge });
}
function clearSessionCookies(res: Response) {
  res.clearCookie(REFRESH_COOKIE, { ...cookieBase, httpOnly: true, path: REFRESH_PATH });
  res.clearCookie(CSRF_COOKIE, { ...cookieBase, path: "/" });
}

type SessionUser = Pick<User, "id" | "name" | "email" | "role" | "tokenVersion">;

async function issue(req: Request, res: Response, user: SessionUser, family: string): Promise<SessionDto> {
  const token = randomToken();
  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenFamily: family,
      tokenHash: sha256(token),
      userAgent: req.get("user-agent")?.slice(0, 300) ?? null,
      expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_DAYS * DAY),
    },
  });
  setSessionCookies(res, token, family);
  res.set("Cache-Control", "no-store");
  return {
    accessToken: await signAccessToken(user, family),
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

/** Ends every session: refresh tokens are revoked and existing access tokens stop working. */
export async function revokeAllSessions(userId: string, tx: Tx = db) {
  await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  await tx.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}
async function revokeFamily(tokenFamily: string) {
  await db.refreshToken.updateMany({ where: { tokenFamily, revokedAt: null }, data: { revokedAt: new Date() } });
  await denySession(tokenFamily);
}

// ---------- lockout ----------
const FREE_ATTEMPTS = 5;

/**
 * Counts the attempt before the password is checked, in one atomic statement, so a burst of
 * parallel guesses can't slip past the limit. From the 5th failure the address is locked for
 * 1, 2, 4 ... up to 60 minutes.
 */
async function reserveAttempt(email: string) {
  const emailHash = sha256(email);
  const rows = await db.$queryRaw<{ failures: number }[]>`
    INSERT INTO "LoginThrottle" ("emailHash", "failures", "lastFailedAt") VALUES (${emailHash}, 1, now())
    ON CONFLICT ("emailHash") DO UPDATE SET
      "failures" = CASE WHEN "LoginThrottle"."lastFailedAt" < now() - interval '24 hours' THEN 1
                        ELSE "LoginThrottle"."failures" + 1 END,
      "lastFailedAt" = now(),
      "lockedUntil" = CASE
        WHEN "LoginThrottle"."lastFailedAt" >= now() - interval '24 hours'
         AND "LoginThrottle"."failures" + 1 >= ${FREE_ATTEMPTS}
        THEN now() + make_interval(mins => LEAST(60, power(2, LEAST("LoginThrottle"."failures" + 1 - ${FREE_ATTEMPTS}, 10))::int))
        ELSE NULL END
    WHERE "LoginThrottle"."lockedUntil" IS NULL OR "LoginThrottle"."lockedUntil" <= now()
    RETURNING "failures"`;
  if (!rows[0]) {
    const row = await db.loginThrottle.findUnique({ where: { emailHash } });
    const minutes = Math.max(1, Math.ceil(((row?.lockedUntil?.getTime() ?? 0) - Date.now()) / 60_000));
    throw new AppError(
      429,
      "ACCOUNT_LOCKED",
      `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}, or reset your password.`,
    );
  }
  return rows[0].failures;
}
const clearAttempts = (email: string, tx: Tx = db) => tx.loginThrottle.deleteMany({ where: { emailHash: sha256(email) } });

async function checkPassword(user: User | null, email: string, password: string) {
  const failures = await reserveAttempt(email);
  if (await verifyPassword(user?.passwordHash, password)) {
    await clearAttempts(email);
    return true;
  }
  if (failures === FREE_ATTEMPTS && user) await securityAlert({ action: "auth.locked", targetType: "User", targetId: user.id });
  return false;
}

// ---------- one-time links ----------
async function createLink(userId: string, purpose: "VERIFY_EMAIL" | "RESET_PASSWORD", ttlMs: number) {
  const token = randomToken();
  await db.$transaction([
    // Only the newest link of each kind works.
    db.oneTimeToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: new Date() } }),
    db.oneTimeToken.create({
      data: { userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + ttlMs) },
    }),
  ]);
  return token;
}
const badLink = () => new AppError(400, "INVALID_TOKEN", "This link has expired or was already used. Request a new one.");
const findLink = (token: string, purpose: "VERIFY_EMAIL" | "RESET_PASSWORD") =>
  db.oneTimeToken.findFirst({
    where: { tokenHash: sha256(token), purpose, usedAt: null, expiresAt: { gt: new Date() } },
    include: { user: true },
  });
async function consumeLink(id: string, tx: Tx) {
  const { count } = await tx.oneTimeToken.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } });
  if (count !== 1) throw badLink();
}

// ---------- routes ----------
route({
  method: "post",
  path: "/auth/register",
  tag,
  summary: "Create an account. Always answers the same way, whether or not the email is taken.",
  access: "public",
  limit: "auth",
  body: registerSchema,
  status: 202,
  handler: async ({ body }) => {
    const passwordHash = await hashPassword(body.password);
    const existing = await db.user.findUnique({ where: { email: body.email } });
    if (existing?.emailVerifiedAt) {
      mailer.accountExists(existing.email);
    } else {
      const data = { name: body.name, passwordHash };
      const user = existing
        ? await db.user.update({ where: { id: existing.id }, data })
        : await db.user.create({ data: { ...data, email: body.email } }).catch((e: unknown) => {
            if (isUniqueViolation(e)) return null; // the same form sent twice at once
            throw e;
          });
      if (user) mailer.verifyEmail(user.email, await createLink(user.id, "VERIFY_EMAIL", DAY));
    }
    return { message: "Check your inbox for a link to confirm your email address." };
  },
});

route({
  method: "post",
  path: "/auth/verify-email",
  tag,
  summary: "Confirm an email address with the emailed token and the account password, then sign in",
  access: "public",
  limit: "auth",
  body: verifyEmailSchema,
  returns: "SessionDto",
  handler: async ({ body, req, res }) => {
    const link = await findLink(body.token, "VERIFY_EMAIL");
    if (!link) throw badLink();
    if (!(await checkPassword(link.user, link.user.email, body.password)))
      throw new AppError(401, "INVALID_CREDENTIALS", "That password doesn't match. Use the one you signed up with.");
    if (link.user.blockedAt) throw new AppError(403, "ACCOUNT_BLOCKED", "This account has been blocked. Contact support.");
    await db.$transaction(async (tx) => {
      await consumeLink(link.id, tx);
      await tx.user.update({ where: { id: link.userId }, data: { emailVerifiedAt: new Date() } });
    });
    return issue(req, res, link.user, randomUUID());
  },
});

route({
  method: "post",
  path: "/auth/resend-verification",
  tag,
  summary: "Send a new confirmation link",
  access: "public",
  limit: "auth",
  body: emailOnlySchema,
  status: 202,
  handler: async ({ body }) => {
    const user = await db.user.findUnique({ where: { email: body.email } });
    if (user && !user.emailVerifiedAt && !user.blockedAt)
      mailer.verifyEmail(user.email, await createLink(user.id, "VERIFY_EMAIL", DAY));
    return { message: "If that account still needs confirming, a new link is on its way." };
  },
});

route({
  method: "post",
  path: "/auth/login",
  tag,
  summary: "Sign in. Returns an access token and sets the refresh cookie",
  access: "public",
  limit: "auth",
  body: loginSchema,
  returns: "SessionDto",
  handler: async ({ body, req, res }) => {
    const user = await db.user.findUnique({ where: { email: body.email } });
    if (!(await checkPassword(user, body.email, body.password)) || !user)
      throw new AppError(401, "INVALID_CREDENTIALS", "Wrong email or password.");
    // Only someone who knows the password learns anything about the account's state.
    if (user.blockedAt) throw new AppError(403, "ACCOUNT_BLOCKED", "This account has been blocked. Contact support.");
    if (!user.emailVerifiedAt)
      throw new AppError(403, "EMAIL_NOT_VERIFIED", "Confirm your email address first. Check your inbox for the link.");
    return issue(req, res, user, randomUUID());
  },
});

route({
  method: "post",
  path: "/auth/refresh",
  tag,
  summary: "Swap the refresh cookie for a new token pair. Reusing an old token ends every session",
  access: "public",
  cookieAuth: true,
  limit: "refresh",
  returns: "SessionDto",
  handler: async ({ req, res }) => {
    const raw = req.cookies?.[REFRESH_COOKIE] as unknown;
    const fail = () => {
      clearSessionCookies(res);
      return new AppError(401, "UNAUTHENTICATED", "Your session has ended. Sign in again.");
    };
    if (typeof raw !== "string") throw fail();
    const token = await db.refreshToken.findUnique({ where: { tokenHash: sha256(raw) }, include: { user: true } });
    if (!token) throw fail();
    if (!safeEqual(req.get(CSRF_HEADER) ?? "", csrfFor(token.tokenFamily)))
      throw new AppError(403, "CSRF_FAILED", "Request blocked. Reload the page and try again.");
    // Ended on purpose (signed out, password changed) or simply too old: not a sign of theft.
    if (token.revokedAt || token.expiresAt <= new Date() || token.user.blockedAt) throw fail();

    // Atomic, so of two simultaneous requests exactly one rotates the token.
    const { count } = await db.refreshToken.updateMany({
      where: { id: token.id, rotatedAt: null, revokedAt: null },
      data: { rotatedAt: new Date() },
    });
    if (count === 0) {
      const now = await db.refreshToken.findUniqueOrThrow({ where: { id: token.id } });
      const withinGrace =
        !now.revokedAt &&
        now.rotatedAt !== null &&
        Date.now() - now.rotatedAt.getTime() < env.REFRESH_GRACE_SECONDS * 1000 &&
        now.userAgent === (req.get("user-agent")?.slice(0, 300) ?? null);
      if (!withinGrace) {
        await revokeAllSessions(token.userId);
        await denySession(token.tokenFamily);
        await securityAlert({
          action: "auth.refresh_token_reused",
          targetType: "User",
          targetId: token.userId,
          meta: { tokenFamily: token.tokenFamily, ip: req.ip ?? null },
        });
        clearSessionCookies(res);
        throw new AppError(401, "TOKEN_REUSED", "We signed you out everywhere to protect your account. Sign in again.");
      }
    }
    return issue(req, res, token.user, token.tokenFamily);
  },
});

route({
  method: "post",
  path: "/auth/logout",
  tag,
  summary: "Sign out this device",
  access: "public",
  cookieAuth: true,
  handler: async ({ req, res }) => {
    const raw = req.cookies?.[REFRESH_COOKIE] as unknown;
    if (typeof raw === "string") {
      const token = await db.refreshToken.findUnique({ where: { tokenHash: sha256(raw) } });
      if (token) await revokeFamily(token.tokenFamily);
    }
    clearSessionCookies(res);
  },
});

route({
  method: "post",
  path: "/auth/logout-all",
  tag,
  summary: "Sign out every device",
  access: "user",
  handler: async ({ user, res }) => {
    await revokeAllSessions(user.id);
    clearSessionCookies(res);
  },
});

route({
  method: "post",
  path: "/auth/forgot-password",
  tag,
  summary: "Email a password reset link. Always answers the same way",
  access: "public",
  limit: "auth",
  body: emailOnlySchema,
  status: 202,
  handler: async ({ body }) => {
    const user = await db.user.findUnique({ where: { email: body.email } });
    if (user && !user.blockedAt)
      mailer.resetPassword(user.email, await createLink(user.id, "RESET_PASSWORD", 30 * 60_000));
    return { message: "If there's an account for that address, a reset link is on its way." };
  },
});

route({
  method: "post",
  path: "/auth/reset-password",
  tag,
  summary: "Set a new password with the emailed token. Signs out every device",
  access: "public",
  limit: "auth",
  body: resetPasswordSchema,
  handler: async ({ body, res }) => {
    const link = await findLink(body.token, "RESET_PASSWORD");
    if (!link) throw badLink();
    const passwordHash = await hashPassword(body.password);
    await db.$transaction(async (tx) => {
      await consumeLink(link.id, tx);
      await tx.user.update({
        where: { id: link.userId },
        // Opening the link proves the person owns the inbox.
        data: { passwordHash, emailVerifiedAt: link.user.emailVerifiedAt ?? new Date() },
      });
      await revokeAllSessions(link.userId, tx);
      await clearAttempts(link.user.email, tx);
      await audit({ action: "auth.password_reset", actorId: link.userId }, tx);
    });
    mailer.passwordChanged(link.user.email);
    clearSessionCookies(res);
  },
});

route({
  method: "post",
  path: "/auth/change-password",
  tag,
  summary: "Change password. Signs out every other device",
  access: "user",
  limit: "auth",
  body: changePasswordSchema,
  returns: "SessionDto",
  handler: async ({ body, user, req, res }) => {
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await checkPassword(row, row.email, body.currentPassword)))
      throw new AppError(400, "VALIDATION_ERROR", "Check the highlighted fields and try again.", {
        fields: { currentPassword: "That isn't your current password" },
      });
    const passwordHash = await hashPassword(body.newPassword);
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      await revokeAllSessions(user.id, tx);
      await audit({ action: "auth.password_changed", actorId: user.id }, tx);
    });
    mailer.passwordChanged(row.email);
    return issue(req, res, await db.user.findUniqueOrThrow({ where: { id: user.id } }), randomUUID());
  },
});

route({
  method: "get",
  path: "/auth/sessions",
  tag,
  summary: "Devices currently signed in",
  access: "user",
  returns: "DeviceSessionDto[]",
  handler: async ({ user }): Promise<DeviceSessionDto[]> => {
    const live = await db.refreshToken.findMany({
      where: { userId: user.id, rotatedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      distinct: ["tokenFamily"],
    });
    const starts = await db.refreshToken.groupBy({
      by: ["tokenFamily"],
      where: { tokenFamily: { in: live.map((t) => t.tokenFamily) } },
      _min: { createdAt: true },
    });
    const startOf = new Map(starts.map((s) => [s.tokenFamily, s._min.createdAt]));
    return live.map((t) => ({
      id: t.tokenFamily,
      userAgent: t.userAgent,
      createdAt: (startOf.get(t.tokenFamily) ?? t.createdAt).toISOString(),
      lastUsedAt: t.createdAt.toISOString(),
      current: t.tokenFamily === user.sessionId,
    }));
  },
});

route({
  method: "delete",
  path: "/auth/sessions/:id",
  tag,
  summary: "Sign out one device",
  access: "user",
  params: idParams,
  handler: async ({ user, params }) => {
    const owned = await db.refreshToken.findFirst({ where: { tokenFamily: params.id, userId: user.id } });
    if (!owned) throw notFound("Session");
    await revokeFamily(params.id);
  },
});

route({
  method: "patch",
  path: "/me",
  tag: "Account",
  summary: "Update your name",
  access: "user",
  body: updateProfileSchema,
  returns: "UserDto",
  handler: async ({ user, body }) =>
    db.user.update({
      where: { id: user.id },
      data: { name: body.name },
      select: { id: true, name: true, email: true, role: true },
    }),
});
