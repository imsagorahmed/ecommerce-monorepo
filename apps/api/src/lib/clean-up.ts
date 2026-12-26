import { db } from "./db.js";

/** Removes tokens and throttle rows nobody needs any more. */
export async function cleanUp() {
  const day = 86_400_000;
  const [now, dayAgo, monthAgo] = [new Date(), new Date(Date.now() - day), new Date(Date.now() - 30 * day)];
  await db.oneTimeToken.deleteMany({ where: { expiresAt: { lt: dayAgo } } });
  await db.refreshToken.deleteMany({ where: { expiresAt: { lt: monthAgo } } });
  await db.loginThrottle.deleteMany({
    where: { lastFailedAt: { lt: dayAgo }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
  });
}
