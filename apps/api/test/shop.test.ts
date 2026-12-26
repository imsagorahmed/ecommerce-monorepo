import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { ADDRESS, V1, app, as, db, guest, makeAddress, makeCoupon, makeProduct, order, redis } from "./helpers.js";

const names = (r: { body: { data: { name: string }[] } }) => r.body.data.map((p) => p.name);

describe("catalog", () => {
  it("searches by word, prefix and near-miss spelling", async () => {
    await makeProduct({ name: "Clay water jug", description: "Unglazed terracotta that keeps water cool." });
    await makeProduct({ name: "Jute market bag", description: "Carries a week of vegetables." });
    expect(names(await guest.get("/products?q=clay"))).toEqual(["Clay water jug"]);
    expect(names(await guest.get("/products?q=terrac"))).toEqual(["Clay water jug"]);
    expect(names(await guest.get("/products?q=markt"))).toEqual(["Jute market bag"]);
    expect(names(await guest.get("/products?q=" + encodeURIComponent("' OR 1=1; --")))).toEqual([]);
    expect((await guest.get("/products?q=" + encodeURIComponent("a & | ! ( :* <->"))).status).toBe(200);
  });

  it("filters and sorts by the price shoppers actually pay", async () => {
    await makeProduct({ name: "Half price", price: 999_99, sale: 50 });
    await makeProduct({ name: "Regular", price: 600_00 });
    await makeProduct({ name: "Hidden", price: 100_00, isActive: false });
    expect(names(await guest.get("/products?sort=price_asc"))).toEqual(["Half price", "Regular"]);
    const r = await guest.get("/products?maxPrice=50000");
    expect(names(r)).toEqual(["Half price"]);
    expect(r.body.data[0]).toMatchObject({ price: 500_00, compareAt: 999_99 });
  });

  it("pages without repeats", async () => {
    const c = await db.category.create({ data: { name: "C", slug: "c" } });
    for (let i = 0; i < 5; i++) await makeProduct({ categoryId: c.id });
    const [a, b] = [await guest.get("/products?pageSize=3&page=1"), await guest.get("/products?pageSize=3&page=2")];
    expect(new Set([...names(a), ...names(b)]).size).toBe(5);
    expect(a.body.meta).toEqual({ page: 1, pageSize: 3, total: 5, totalPages: 2 });
  });

  it("doesn't reveal exact stock", async () => {
    const p = await makeProduct({ stock: 874 });
    const r = await guest.get(`/products/${p.slug}`);
    expect(r.body.data.variants[0].available).toBe(6);
    expect(JSON.stringify(r.body)).not.toContain("874");
  });

  it.skipIf(!redis)("keeps serving when the cache is unreachable", async () => {
    await makeProduct({ name: "Lamp" });
    redis!.disconnect();
    expect(names(await guest.get("/products"))).toEqual(["Lamp"]);
    await redis!.connect();
  });
});

describe("cart", () => {
  it("prices guest carts itself and refuses client prices", async () => {
    const p = await makeProduct({ price: 250_00 });
    const line = { variantId: p.variantId, quantity: 2 };
    const r = await guest.post("/cart/quote", { items: [line] });
    expect(r.body.data).toMatchObject({ subtotal: 500_00, shipping: 80_00, total: 580_00 });
    expect((await guest.post("/cart/quote", { items: [{ ...line, unitPrice: 1 }] })).status).toBe(400);
  });

  it("merges a guest cart, and merging twice changes nothing", async () => {
    const [a, b] = [await makeProduct(), await makeProduct()];
    const u = await as();
    await u.post("/cart/items", { variantId: a.variantId, quantity: 1 });
    const items = [{ variantId: a.variantId, quantity: 3 }, { variantId: b.variantId, quantity: 2 }, { variantId: randomUUID(), quantity: 1 }];
    await u.post("/cart/merge", { items });
    const r = await u.post("/cart/merge", { items });
    expect(r.body.data.lines.map((l: { quantity: number }) => l.quantity)).toEqual([3, 2]);
  });

  it("won't add more than is in stock", async () => {
    const p = await makeProduct({ stock: 3 });
    const u = await as();
    const results = await Promise.all([1, 2, 3, 4].map(() => u.post("/cart/items", { variantId: p.variantId, quantity: 1 })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(3);
  });
});

describe("checkout", () => {
  async function ready(over: Parameters<typeof makeProduct>[0] = {}, quantity = 1) {
    const p = await makeProduct({ price: 1000_00, ...over });
    const u = await as();
    await u.post("/cart/items", { variantId: p.variantId, quantity });
    return { p, u, address: await makeAddress(u.user.id) };
  }

  it("places an order, takes stock, empties the cart, and keeps the price even if it changes later", async () => {
    const { p, u, address } = await ready({}, 2);
    const r = await u.post("/checkout", order(address.id, 2080_00));
    expect(r.status).toBe(201);
    await db.product.update({ where: { id: p.id }, data: { price: 1 } });
    const saved = (await u.get(`/orders/${r.body.data.id}`)).body.data;
    expect(saved).toMatchObject({ total: 2080_00, status: "PENDING", paymentStatus: "UNPAID", itemCount: 2 });
    expect((await db.variant.findUniqueOrThrow({ where: { id: p.variantId } })).stock).toBe(8);
    expect((await u.get("/cart")).body.data.lines).toEqual([]);
  });

  it("refuses a total that differs from its own", async () => {
    const { u, address } = await ready();
    const r = await u.post("/checkout", order(address.id, 1));
    expect(r.body.error).toMatchObject({ code: "PRICE_CHANGED", details: { total: 1080_00 } });
    expect(await db.order.count()).toBe(0);
  });

  it("never oversells the last item", async () => {
    const p = await makeProduct({ price: 1000_00, stock: 1 });
    const buyers = await Promise.all(Array.from({ length: 6 }, () => as()));
    const addresses = await Promise.all(buyers.map((b) => makeAddress(b.user.id)));
    await Promise.all(buyers.map((b) => b.post("/cart/items", { variantId: p.variantId, quantity: 1 })));
    const results = await Promise.all(buyers.map((b, i) => b.post("/checkout", order(addresses[i]!.id, 1080_00))));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    expect((await db.variant.findUniqueOrThrow({ where: { id: p.variantId } })).stock).toBe(0);
  });

  it("creates one order when the button is pressed several times", async () => {
    const { u, address } = await ready();
    const body = order(address.id, 1080_00);
    const results = await Promise.all([1, 2, 3].map(() => u.post("/checkout", body)));
    expect(new Set(results.map((r) => r.body.data.id)).size).toBe(1);
    expect(await db.order.count()).toBe(1);
  });

  it("applies coupons and holds their limit under parallel checkouts", async () => {
    const p = await makeProduct({ price: 1000_00, stock: 50 });
    await makeCoupon({ usageLimit: 2 });
    const buyers = await Promise.all(Array.from({ length: 5 }, () => as()));
    const addresses = await Promise.all(buyers.map((b) => makeAddress(b.user.id)));
    await Promise.all(buyers.map((b) => b.post("/cart/items", { variantId: p.variantId, quantity: 1 })));
    const results = await Promise.all(
      buyers.map((b, i) => b.post("/checkout", order(addresses[i]!.id, 980_00, { couponCode: "save10" }))),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.body.error?.code === "COUPON_INVALID")).toHaveLength(3);
    expect((await db.coupon.findFirstOrThrow()).usedCount).toBe(2);
  });

  it("explains why a coupon doesn't apply", async () => {
    const p = await makeProduct({ price: 100_00 });
    await makeCoupon({ code: "BIG", minSubtotal: 500_00 });
    await makeCoupon({ code: "OLD", endsAt: new Date(Date.now() - 1) });
    for (const [code, text] of [["BIG", "Spend ৳500"], ["OLD", "expired"], ["NOPE", "isn't valid"]]) {
      const r = await guest.post("/cart/quote", { items: [{ variantId: p.variantId, quantity: 1 }], couponCode: code });
      expect(r.body.data.discount).toBe(0);
      expect(r.body.data.coupon.message).toContain(text);
    }
  });

  it("cancelling returns stock and the coupon, once", async () => {
    await makeCoupon();
    const { p, u, address } = await ready();
    const { id } = (await u.post("/checkout", order(address.id, 980_00, { couponCode: "SAVE10" }))).body.data;
    const results = await Promise.all([1, 2, 3].map(() => u.post(`/orders/${id}/cancel`)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await db.variant.findUniqueOrThrow({ where: { id: p.variantId } })).stock).toBe(10);
    expect((await db.coupon.findFirstOrThrow()).usedCount).toBe(0);
  });
});

describe("ownership (IDOR)", () => {
  it("hides other people's orders, addresses, carts and sessions", async () => {
    const [owner, other] = [await as(), await as()];
    const p = await makeProduct({ price: 1000_00 });
    const address = await makeAddress(owner.user.id);
    await owner.post("/cart/items", { variantId: p.variantId, quantity: 1 });
    const { id } = (await owner.post("/checkout", order(address.id, 1080_00))).body.data;
    await owner.post("/cart/items", { variantId: p.variantId, quantity: 1 });
    await other.post("/cart/items", { variantId: p.variantId, quantity: 1 });
    const session = (await owner.get("/auth/sessions")).body.data[0].id;

    expect((await other.get(`/orders/${id}`)).status).toBe(404);
    expect((await other.post(`/orders/${id}/cancel`)).status).toBe(404);
    expect((await other.put(`/addresses/${address.id}`, ADDRESS)).status).toBe(404);
    expect((await other.del(`/addresses/${address.id}`)).status).toBe(404);
    expect((await other.post("/checkout", order(address.id, 1080_00))).status).toBe(404);
    expect((await other.del(`/auth/sessions/${session}`)).status).toBe(404);
    await other.put(`/cart/items/${p.variantId}`, { quantity: 0 });
    expect((await owner.get("/cart")).body.data.lines).toHaveLength(1);
  });
});

describe("reviews", () => {
  it("only accepts one review, from someone who received the product", async () => {
    const [u, admin, p] = [await as(), await as({ role: "ADMIN" }), await makeProduct({ price: 1000_00 })];
    const review = { rating: 4, title: "Solid", body: "Does what it says it does." };
    expect((await u.post(`/products/${p.slug}/reviews`, review)).status).toBe(403);
    const address = await makeAddress(u.user.id);
    await u.post("/cart/items", { variantId: p.variantId, quantity: 1 });
    const { id } = (await u.post("/checkout", order(address.id, 1080_00))).body.data;
    for (const status of ["CONFIRMED", "SHIPPED", "DELIVERED"])
      expect((await admin.patch(`/admin/orders/${id}/status`, { status })).status).toBe(200);
    expect((await u.get(`/orders/${id}`)).body.data.paymentStatus).toBe("PAID");
    expect((await u.post(`/products/${p.slug}/reviews`, review)).status).toBe(201);
    expect((await u.post(`/products/${p.slug}/reviews`, review)).status).toBe(409);
    expect((await guest.get(`/products/${p.slug}`)).body.data).toMatchObject({ ratingAvg: 4, ratingCount: 1 });
    expect((await guest.get(`/products/${p.slug}/reviews`)).body.data[0].author).toBe("Nadia R.");
  });
});

describe("admin", () => {
  const productBody = (categoryId: string, over: object = {}) => ({
    name: "New lamp", slug: "new-lamp", description: "A lamp for reading in bed at night.", categoryId, price: 500_00,
    isActive: true, isFeatured: false, salePercent: null, saleStartsAt: null, saleEndsAt: null,
    images: [{ url: "/lamp.svg", alt: "A lamp", color: null }],
    variants: [{ sku: "LAMP-1", size: null, color: null, colorHex: null, priceAdjustment: 0, stock: 5 }],
    ...over,
  });

  it("keeps every admin endpoint away from guests and customers", async () => {
    const { routeRegistry } = await import("../src/lib/http.js");
    const admin = routeRegistry.filter((r) => r.path.startsWith("/admin"));
    expect(admin.length).toBeGreaterThan(20);
    const u = await as();
    for (const r of admin) {
      const path = V1 + r.path.replace(/:\w+/, randomUUID());
      expect((await request(app)[r.method](path)).status, `${r.method} ${r.path} as guest`).toBe(401);
      expect((await request(app)[r.method](path).set("Authorization", `Bearer ${u.token}`)).status, `${r.method} ${r.path} as customer`).toBe(403);
    }
  });

  it("creates and edits products without losing sales made meanwhile", async () => {
    const admin = await as({ role: "ADMIN" });
    const c = await db.category.create({ data: { name: "Lamps", slug: "lamps" } });
    const created = await admin.post("/admin/products", productBody(c.id));
    expect(created.status).toBe(201);
    const { id, variants } = created.body.data;
    await db.variant.update({ where: { id: variants[0].id }, data: { stock: 3 } }); // two sold while the form was open
    const save = (stock: number) =>
      admin.put(`/admin/products/${id}`, productBody(c.id, { price: 450_00, variants: [{ ...variants[0], stock, stockWas: 5 }] }));
    expect((await save(5)).body.data).toMatchObject({ price: 450_00, variants: [{ stock: 3 }] });
    expect((await save(1)).status).toBe(409);
    expect((await admin.post("/admin/products", productBody(c.id))).status).toBe(409);
    expect((await admin.post("/admin/products", productBody(c.id, { slug: "x-1", images: [{ url: "javascript:alert(1)", alt: "bad", color: null }] }))).status).toBe(400);
  });

  it("limits what plain admins can do to staff accounts", async () => {
    const [root, admin, u] = [await as({ role: "SUPER_ADMIN" }), await as({ role: "ADMIN" }), await as()];
    expect((await admin.patch(`/admin/users/${u.user.id}/role`, { role: "ADMIN" })).status).toBe(403);
    expect((await admin.patch(`/admin/users/${root.user.id}/blocked`, { blocked: true })).status).toBe(403);
    expect((await root.patch(`/admin/users/${root.user.id}/role`, { role: "CUSTOMER" })).status).toBe(403);
    expect((await root.patch(`/admin/users/${admin.user.id}/role`, { role: "CUSTOMER" })).status).toBe(204);
    expect((await admin.get("/admin/orders")).status).toBe(403); // demotion applies at once
    expect((await root.patch(`/admin/users/${u.user.id}/blocked`, { blocked: true })).status).toBe(204);
    expect((await u.get("/orders")).status).toBe(401);
    const users = await root.get("/admin/users");
    expect(JSON.stringify(users.body)).not.toMatch(/argon2|passwordHash/);
  });

  it("enforces the order of statuses and reports sales", async () => {
    const [admin, u, p] = [await as({ role: "ADMIN" }), await as(), await makeProduct({ price: 1000_00 })];
    const address = await makeAddress(u.user.id);
    await u.post("/cart/items", { variantId: p.variantId, quantity: 1 });
    const { id } = (await u.post("/checkout", order(address.id, 1080_00))).body.data;
    expect((await admin.patch(`/admin/orders/${id}/status`, { status: "DELIVERED" })).body.error.code).toBe("INVALID_TRANSITION");
    const a = (await admin.get("/admin/analytics?days=7")).body.data;
    expect(a).toMatchObject({ revenue: 1080_00, orders: 1, averageOrder: 1080_00 });
    expect(a.daily).toHaveLength(7);
    expect(a.daily.at(-1)).toMatchObject({ revenue: 1080_00, orders: 1 });
  });
});

describe("HTTP", () => {
  it("sends security headers, a request id, and safe errors", async () => {
    const r = await guest.get("/nope");
    expect(r.status).toBe(404);
    expect(r.headers).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "SAMEORIGIN" });
    expect(r.headers["content-security-policy"]).toBeTruthy();
    expect(r.headers["strict-transport-security"]).toBeTruthy();
    expect(r.headers["x-powered-by"]).toBeUndefined();
    expect(r.body.error.requestId).toBe(r.headers["x-request-id"]);
    const bad = await request(app).post(`${V1}/auth/login`).set("Content-Type", "application/json").send("{oops");
    expect(bad.status).toBe(400);
  });

  it("answers CORS only for allowed origins and blocks foreign writes", async () => {
    const ok = await request(app).get(`${V1}/categories`).set("Origin", "http://shop.test");
    expect(ok.headers["access-control-allow-origin"]).toBe("http://shop.test");
    const evil = await request(app).get(`${V1}/categories`).set("Origin", "https://evil.example");
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();
    expect((await request(app).post(`${V1}/cart/quote`).set("Origin", "https://evil.example").send({ items: [] })).status).toBe(403);
  });

  it("documents every endpoint", async () => {
    const { routeRegistry } = await import("../src/lib/http.js");
    const doc = (await request(app).get("/api/docs.json")).body;
    const count = Object.values(doc.paths as Record<string, object>).reduce((n, p) => n + Object.keys(p).length, 0);
    expect(count).toBe(routeRegistry.length);
    expect((await request(app).get("/api/docs/")).status).toBe(200);
  });
});
