import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import argon2 from "argon2";
import { env } from "../env.js";

/** 256 bits of randomness, 43 URL-safe characters. */
export const randomToken = () => randomBytes(32).toString("base64url");
export const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

export function safeEqual(a: string, b: string) {
  // Hash first so inputs of different length can be compared in constant time.
  return timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
}

/** CSRF token tied to one sign-in, so a cookie planted by another site won't match. */
export const csrfFor = (tokenFamily: string) =>
  createHmac("sha256", env.CSRF_SECRET).update(tokenFamily).digest("base64url");

// OWASP's recommended Argon2id settings: 19 MiB, 2 passes, 1 lane.
const ARGON = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
export const hashPassword = (p: string) => argon2.hash(p, ARGON);
const dummyHash = hashPassword(randomToken());
/** Takes the same time whether or not the account exists. */
export async function verifyPassword(hash: string | undefined, password: string) {
  const ok = await argon2.verify(hash ?? (await dummyHash), password);
  return hash !== undefined && ok;
}
