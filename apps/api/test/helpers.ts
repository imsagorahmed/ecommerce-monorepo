import { randomUUID } from "node:crypto";
import type { Role } from "@repo/shared";
import { ipKeyGenerator } from "express-rate-limit";
import request, { type Response } from "supertest";
import { afterAll, beforeEach } from "vitest";
import { createApp } from "../src/app.js";
import { hashPassword } from "../src/lib/crypto.js";
import { db } from "../src/lib/db.js";
import { testOutbox } from "../src/lib/mailer.js";
import { limits } from "../src/lib/rate-limit.js";
import { redis } from "../src/lib/redis.js";

export { db, redis, testOutbox };
export const app = createApp();
export const ORIGIN = "http://shop.test";
export const V1 = "/api/v1";
export const PASSWORD = "Correct-Horse-42";
const passwordHash = hashPassword(PASSWORD);

beforeEach(async () => {
  await db.$executeRaw`TRUNCATE "User", "Category", "Coupon", "Order", "AuditLog", "LoginThrottle" CASCADE`;
  await redis?.flushdb();
  // Without Redis the counters live in memory, so clear them by address.
  if (!redis) for (const l of Object.values(limits)) for (const ip of ["127.0.0.1", "::ffff:127.0.0.1", "::1"]) l.resetKey(ipKeyGenerator(ip));
  testOutbox.length = 0;
});
afterAll(async () => {
  await db.$disconnect();
  await redis?.quit();
});

export const makeUser = async (over: { email?: string; role?: Role; verified?: boolean; name?: string } = {}) =>
  db.user.create({
    data: {
      email: over.email ?? `${randomUUID()}@test.dev`,
      name: over.name ?? "Nadia Rahman",
      role: over.role ?? "CUSTOMER",
      passwordHash: await passwordHash,
      emailVerifiedAt: over.verified === false ? null : new Date(),
    },
  });

export function cookiesOf(res: Response) {
  const jar: Record<string, string> = {};
  for (const c of (res.headers["set-cookie"] as unknown as string[] | undefined) ?? []) {
    const [name, value] = c.split(";")[0]!.split("=") as [string, string];
    jar[name] = value;
  }
  return jar;
}
export type Jar = Record<string, string>;

export const login = async (email: string, password = PASSWORD) => {
  const res = await request(app).post(`${V1}/auth/login`).set("Origin", ORIGIN).send({ email, password });
  return { res, jar: cookiesOf(res), token: res.body?.data?.accessToken as string };
};
export const refresh = (jar: Jar, headers: Record<string, string> = {}) =>
  request(app)
    .post(`${V1}/auth/refresh`)
    .set({
      Origin: ORIGIN,
      Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; "),
      "x-csrf-token": jar.csrf_token ?? "",
      ...headers,
    });

/** A signed-in client. */
export async function as(over: Parameters<typeof makeUser>[0] = {}) {
  const user = await makeUser(over);
  const { token, jar } = await login(user.email);
  const call = (method: "get" | "post" | "put" | "patch" | "delete") => (path: string, body?: object) => {
    const r = request(app)[method](V1 + path).set("Authorization", `Bearer ${token}`);
    return body ? r.send(body) : r;
  };
  return { user, token, jar, get: call("get"), post: call("post"), put: call("put"), patch: call("patch"), del: call("delete") };
}
export const guest = {
  get: (path: string) => request(app).get(V1 + path),
  post: (path: string, body: object) => request(app).post(V1 + path).send(body),
};

let n = 0;
export async function makeProduct(over: { name?: string; description?: string; price?: number; stock?: number; categoryId?: string; isActive?: boolean; sale?: number } = {}) {
  n++;
  const categoryId = over.categoryId ?? (await db.category.create({ data: { name: `Cat ${n}`, slug: `cat-${n}` } })).id;
  const p = await db.product.create({
    data: {
      name: over.name ?? `Product ${n}`,
      slug: `product-${n}`,
      description: over.description ?? "A plain product used in tests.",
      price: over.price ?? 100_00,
      isActive: over.isActive ?? true,
      categoryId,
      ...(over.sale && {
        salePercent: over.sale,
        saleStartsAt: new Date(Date.now() - 1000),
        saleEndsAt: new Date(Date.now() + 3_600_000),
      }),
      images: { create: { url: "/x.svg", alt: "Product" } },
      variants: { create: { sku: `SKU-${n}`, stock: over.stock ?? 10 } },
    },
    include: { variants: true },
  });
  return { ...p, variantId: p.variants[0]!.id };
}
export const makeCoupon = (over: Partial<{ code: string; value: number; usageLimit: number; perUserLimit: number; minSubtotal: number; endsAt: Date }> = {}) =>
  db.coupon.create({
    data: {
      code: "SAVE10",
      type: "PERCENT",
      value: 10,
      startsAt: new Date(Date.now() - 1000),
      endsAt: new Date(Date.now() + 3_600_000),
      ...over,
    },
  });
export const ADDRESS = { fullName: "Nadia Rahman", phone: "01712345678", line1: "House 12, Road 5", city: "Dhaka", postcode: "1209" };
export const makeAddress = (userId: string) => db.address.create({ data: { ...ADDRESS, userId, isDefault: true } });

export const order = (addressId: string, expectedTotal: number, over: object = {}) => ({
  addressId,
  expectedTotal,
  paymentMethod: "COD",
  idempotencyKey: randomUUID(),
  ...over,
});
