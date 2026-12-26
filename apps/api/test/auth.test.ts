import request from "supertest";
import { describe, expect, it } from "vitest";
import { ORIGIN, PASSWORD, V1, app, as, cookiesOf, db, guest, login, makeUser, refresh, testOutbox } from "./helpers.js";

const linkToken = () => /#token=([\w-]+)/.exec(testOutbox.at(-1)?.text ?? "")?.[1] ?? "";
/** Pretend the last rotation happened a while ago, outside the grace window. */
const age = () => db.$executeRaw`UPDATE "RefreshToken" SET "rotatedAt" = "rotatedAt" - interval '1 minute' WHERE "rotatedAt" IS NOT NULL`;

describe("registration", () => {
  it("registers, refuses sign-in until confirmed, then signs in from the link", async () => {
    const input = { name: "Rafi", email: "Rafi@Test.dev", password: PASSWORD };
    expect((await guest.post("/auth/register", input)).status).toBe(202);
    expect((await login("rafi@test.dev")).res.body.error.code).toBe("EMAIL_NOT_VERIFIED");
    const token = linkToken();
    const wrong = await guest.post("/auth/verify-email", { token, password: "Wrong-Password-1" });
    expect(wrong.status).toBe(401);
    const ok = await guest.post("/auth/verify-email", { token, password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user).toEqual({ id: expect.any(String), name: "Rafi", email: "rafi@test.dev", role: "CUSTOMER" });
    expect((await guest.post("/auth/verify-email", { token, password: PASSWORD })).body.error.code).toBe("INVALID_TOKEN");
  });

  it("answers identically for a taken email", async () => {
    await makeUser({ email: "taken@test.dev" });
    const fresh = await guest.post("/auth/register", { name: "Ab", email: "new@test.dev", password: PASSWORD });
    const taken = await guest.post("/auth/register", { name: "Ab", email: "taken@test.dev", password: PASSWORD });
    expect([taken.status, taken.body]).toEqual([fresh.status, fresh.body]);
    expect(testOutbox.at(-1)?.subject).toContain("already have");
  });

  it("rejects extra fields such as role", async () => {
    const r = await guest.post("/auth/register", { name: "Eve", email: "eve@test.dev", password: PASSWORD, role: "SUPER_ADMIN" });
    expect(r.status).toBe(400);
    expect(await db.user.count()).toBe(0);
  });

  it("stores passwords as Argon2id and tokens only as hashes", async () => {
    await guest.post("/auth/register", { name: "Rafi", email: "r@test.dev", password: PASSWORD });
    expect((await db.user.findFirstOrThrow()).passwordHash).toMatch(/^\$argon2id\$/);
    expect((await db.oneTimeToken.findFirstOrThrow()).tokenHash).not.toBe(linkToken());
  });
});

describe("sign-in protection", () => {
  it("locks after 5 failures, even for the right password, and treats unknown emails the same", async () => {
    const u = await makeUser();
    for (const email of [u.email, "nobody@test.dev"]) {
      for (let i = 0; i < 5; i++) expect((await login(email, "nope")).res.body.error.code).toBe("INVALID_CREDENTIALS");
      expect((await login(email)).res.body.error.code).toBe("ACCOUNT_LOCKED");
    }
    expect(await db.auditLog.count({ where: { action: "auth.locked", severity: "SECURITY" } })).toBe(1);
  });

  it("can't be beaten by sending guesses in parallel", async () => {
    const u = await makeUser();
    const codes = (await Promise.all(Array.from({ length: 15 }, () => login(u.email, "nope")))).map((r) => r.res.body.error.code);
    expect(codes.filter((c) => c === "INVALID_CREDENTIALS")).toHaveLength(5);
  });

  it("lets people back in when the lock ends, and clears the count", async () => {
    const u = await makeUser();
    for (let i = 0; i < 5; i++) await login(u.email, "nope");
    await db.loginThrottle.updateMany({ data: { lockedUntil: new Date(Date.now() - 1) } });
    expect((await login(u.email)).res.status).toBe(200);
    expect(await db.loginThrottle.count()).toBe(0);
  });

  it("rate limits by visitor address, and ignores a faked address", async () => {
    const hit = (h: Record<string, string>) =>
      request(app).post(`${V1}/auth/forgot-password`).set(h).send({ email: "a@test.dev" });
    for (let i = 0; i < 20; i++) await hit({ "x-client-ip": `10.0.0.${i}`, "x-forwarded-for": `10.1.0.${i}` });
    const blocked = await hit({ "x-client-ip": "10.0.0.99", "x-forwarded-for": "10.1.0.99" });
    expect(blocked.body.error.code).toBe("RATE_LIMITED");
    const viaSite = await hit({ "x-client-ip": "10.0.0.99", "x-proxy-secret": "test-proxy-secret-0123456789abcdef01234" });
    expect(viaSite.status).toBe(202);
  });
});

describe("refresh tokens", () => {
  it("sets a hardened cookie and never returns the refresh token in the body", async () => {
    const { res, jar } = await login((await makeUser()).email);
    const cookie = (res.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith("refresh_token"))!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(JSON.stringify(res.body)).not.toContain(jar.refresh_token);
  });

  it("rotates on every use", async () => {
    const { jar } = await login((await makeUser()).email);
    const r = await refresh(jar);
    expect(r.status).toBe(200);
    expect(cookiesOf(r).refresh_token).not.toBe(jar.refresh_token);
  });

  it("treats a reused token as theft: ends every session everywhere and records an alert", async () => {
    const u = await makeUser();
    const [phone, laptop] = [await login(u.email), await login(u.email)];
    const next = cookiesOf(await refresh(phone.jar));
    await age();
    expect((await refresh(phone.jar)).body.error.code).toBe("TOKEN_REUSED");
    expect((await refresh(next)).status).toBe(401);
    expect((await refresh(laptop.jar)).status).toBe(401);
    const orders = await request(app).get(`${V1}/orders`).set("Authorization", `Bearer ${laptop.token}`);
    expect(orders.status).toBe(401);
    expect(await db.auditLog.count({ where: { action: "auth.refresh_token_reused", severity: "SECURITY" } })).toBe(1);
  });

  it("tolerates an instant repeat from the same browser, but not from another one", async () => {
    const { jar } = await login((await makeUser()).email);
    await refresh(jar);
    expect((await refresh(jar)).status).toBe(200);
    expect((await refresh(jar, { "User-Agent": "Other/1.0" })).body.error.code).toBe("TOKEN_REUSED");
  });

  it("doesn't mistake a signed-out device for theft", async () => {
    const u = await makeUser();
    const [a, b] = [await as(), await login(u.email)];
    const other = await login(u.email);
    await request(app).delete(`${V1}/auth/sessions/${(await db.refreshToken.findFirstOrThrow({ where: { userId: u.id } })).tokenFamily}`).set("Authorization", `Bearer ${other.token}`);
    expect((await refresh(b.jar)).body.error.code).toBe("UNAUTHENTICATED");
    expect((await refresh(other.jar)).status).toBe(200);
    expect((await refresh(a.jar)).status).toBe(200);
  });

  it("refuses refresh without a trusted origin or a matching CSRF token", async () => {
    const { jar } = await login((await makeUser()).email);
    expect((await refresh(jar, { Origin: "https://evil.example" })).status).toBe(403);
    expect((await refresh(jar, { Origin: "" })).status).toBe(403);
    expect((await refresh(jar, { "x-csrf-token": "wrong" })).status).toBe(403);
    expect((await refresh({ ...jar, csrf_token: "planted" })).status).toBe(403);
    expect((await refresh(jar)).status).toBe(200);
  });

  it("logout kills the access token immediately", async () => {
    const u = await as();
    expect((await u.get("/orders")).status).toBe(200);
    await request(app)
      .post(`${V1}/auth/logout`)
      .set({ Origin: ORIGIN, Cookie: `refresh_token=${u.jar.refresh_token}; csrf_token=${u.jar.csrf_token}`, "x-csrf-token": u.jar.csrf_token! })
      .expect(204);
    expect((await u.get("/orders")).status).toBe(401);
    expect((await refresh(u.jar)).status).toBe(401);
  });
});

describe("passwords", () => {
  it("resets by email once, signs out everywhere, and lifts a lockout", async () => {
    const u = await as();
    for (let i = 0; i < 5; i++) await login(u.user.email, "nope");
    await guest.post("/auth/forgot-password", { email: u.user.email });
    await expect.poll(() => linkToken()).not.toBe("");
    const token = linkToken();
    const body = { token, password: "Brand-New-Pass-9" };
    expect((await guest.post("/auth/reset-password", body)).status).toBe(204);
    expect((await guest.post("/auth/reset-password", body)).status).toBe(400);
    expect((await u.get("/orders")).status).toBe(401);
    expect((await login(u.user.email, "Brand-New-Pass-9")).res.status).toBe(200);
  });

  it("refuses expired reset links", async () => {
    const u = await makeUser();
    await guest.post("/auth/forgot-password", { email: u.email });
    await expect.poll(() => linkToken()).not.toBe("");
    await db.oneTimeToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    expect((await guest.post("/auth/reset-password", { token: linkToken(), password: PASSWORD })).status).toBe(400);
  });

  it("rejects tampered and unsigned access tokens", async () => {
    const u = await as();
    const [h, p] = u.token.split(".");
    const none = Buffer.from('{"alg":"none"}').toString("base64url");
    for (const t of [`${h}.${p}.AAAA`, `${none}.${p}.x`, "junk"])
      expect((await request(app).get(`${V1}/orders`).set("Authorization", `Bearer ${t}`)).status).toBe(401);
  });
});
