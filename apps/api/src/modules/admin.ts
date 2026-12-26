import {
  type AdminOrderDto,
  type AdminOrderRowDto,
  type AdminProductDto,
  type AdminProductRowDto,
  type AdminReviewDto,
  type AdminUserDto,
  type AnalyticsDto,
  type AuditEntryDto,
  type CouponDto,
  LOW_STOCK_THRESHOLD,
  ORDER_STATUSES,
  ORDER_TRANSITIONS,
  type ProductInput,
  adminListQuery,
  adminOrderQuery,
  adminProductQuery,
  adminUserQuery,
  analyticsQuery,
  categoryInputSchema,
  couponInputSchema,
  idParams,
  orderStatusSchema,
  productInputSchema,
  userBlockSchema,
  userRoleSchema,
} from "@repo/shared";
import type { Coupon } from "../generated/prisma/client.js";
import { audit } from "../lib/audit.js";
import { type Prisma, type Tx, db, isUniqueViolation } from "../lib/db.js";
import { AppError, conflict, forbidden, notFound } from "../lib/errors.js";
import { paged, route } from "../lib/http.js";
import { mailer } from "../lib/mailer.js";
import { clearCatalogCache } from "../lib/redis.js";
import { revokeAllSessions } from "./auth.js";
import { listCategories, refreshRating } from "./catalog.js";
import { orderInclude, summaryInclude, toDetail, toSummary, transition } from "./orders.js";
import { priceOf } from "./pricing.js";

const tag = "Admin";
const STAFF = ["ADMIN", "SUPER_ADMIN"] as const;
const contains = (q: string) => ({ contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });
const skipTake = (q: { page: number; pageSize: number }) => ({ skip: (q.page - 1) * q.pageSize, take: q.pageSize });
const uniqueOr = (message: string, field: string) => (err: unknown) => {
  if (isUniqueViolation(err)) throw conflict(message, { [field]: message });
  throw err;
};

// ---------- products ----------
const productInclude = {
  images: { orderBy: { sortOrder: "asc" } },
  variants: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.ProductInclude;

const toAdminProduct = (p: Prisma.ProductGetPayload<{ include: typeof productInclude }>): AdminProductDto => ({
  id: p.id,
  name: p.name,
  slug: p.slug,
  description: p.description,
  categoryId: p.categoryId,
  price: p.price,
  isActive: p.isActive,
  isFeatured: p.isFeatured,
  salePercent: p.salePercent,
  saleStartsAt: p.saleStartsAt?.toISOString() ?? null,
  saleEndsAt: p.saleEndsAt?.toISOString() ?? null,
  images: p.images.map(({ url, alt, color }) => ({ url, alt, color })),
  variants: p.variants.map((v) => ({
    id: v.id,
    sku: v.sku,
    size: v.size,
    color: v.color,
    colorHex: v.colorHex,
    priceAdjustment: v.priceAdjustment,
    stock: v.stock,
  })),
});

/** Copies fields one by one: nothing outside this list can ever be written. */
const productData = (b: ProductInput) => ({
  name: b.name,
  slug: b.slug,
  description: b.description,
  categoryId: b.categoryId,
  price: b.price,
  isActive: b.isActive,
  isFeatured: b.isFeatured,
  salePercent: b.salePercent,
  saleStartsAt: b.salePercent === null ? null : b.saleStartsAt,
  saleEndsAt: b.salePercent === null ? null : b.saleEndsAt,
});
const variantData = (v: ProductInput["variants"][number], sortOrder: number) => ({
  sku: v.sku,
  size: v.size || null,
  color: v.color || null,
  colorHex: v.colorHex,
  priceAdjustment: v.priceAdjustment,
  sortOrder,
});
const imageData = (images: ProductInput["images"]) =>
  images.map((i, sortOrder) => ({ url: i.url, alt: i.alt, color: i.color || null, sortOrder }));

async function requireCategory(id: string, tx: Tx) {
  if (!(await tx.category.findUnique({ where: { id } })))
    throw new AppError(400, "VALIDATION_ERROR", "Check the highlighted fields and try again.", {
      fields: { categoryId: "Choose a category" },
    });
}
const productClash = uniqueOr("That web address or SKU is already used by another product.", "slug");

route({
  method: "get",
  path: "/admin/products",
  tag,
  summary: "All products, including hidden ones",
  access: STAFF,
  query: adminProductQuery,
  returns: "ApiPage<AdminProductRowDto>",
  handler: async ({ query }) => {
    const where: Prisma.ProductWhereInput = {
      ...(query.q && { OR: [{ name: contains(query.q) }, { variants: { some: { sku: contains(query.q) } } }] }),
      ...(query.stock === "low" && { variants: { some: { stock: { lte: LOW_STOCK_THRESHOLD } } } }),
    };
    const [rows, total] = await Promise.all([
      db.product.findMany({ where, include: { ...productInclude, category: true }, orderBy: { createdAt: "desc" }, ...skipTake(query) }),
      db.product.count({ where }),
    ]);
    return paged(
      rows.map(
        (p): AdminProductRowDto => ({
          id: p.id,
          name: p.name,
          slug: p.slug,
          category: p.category.name,
          price: p.price,
          isActive: p.isActive,
          isFeatured: p.isFeatured,
          onSale: priceOf(p).compareAt !== null,
          stock: p.variants.reduce((n, v) => n + v.stock, 0),
          imageUrl: p.images[0]?.url ?? null,
        }),
      ),
      total,
      query,
    );
  },
});
route({
  method: "get",
  path: "/admin/products/:id",
  tag,
  summary: "One product, ready to edit",
  access: STAFF,
  params: idParams,
  returns: "AdminProductDto",
  handler: async ({ params }) => {
    const p = await db.product.findUnique({ where: { id: params.id }, include: productInclude });
    if (!p) throw notFound("Product");
    return toAdminProduct(p);
  },
});
route({
  method: "post",
  path: "/admin/products",
  tag,
  summary: "Add a product",
  access: STAFF,
  body: productInputSchema,
  status: 201,
  returns: "AdminProductDto",
  handler: async ({ body, user }) => {
    const p = await db
      .$transaction(async (tx) => {
        await requireCategory(body.categoryId, tx);
        const created = await tx.product.create({
          data: {
            ...productData(body),
            images: { create: imageData(body.images) },
            variants: { create: body.variants.map((v, i) => ({ ...variantData(v, i), stock: v.stock })) },
          },
          include: productInclude,
        });
        await audit({ action: "product.created", actorId: user.id, targetType: "Product", targetId: created.id, meta: { name: created.name } }, tx);
        return created;
      })
      .catch(productClash);
    await clearCatalogCache();
    return toAdminProduct(p);
  },
});
route({
  method: "put",
  path: "/admin/products/:id",
  tag,
  summary: "Edit a product, its images and its variants",
  access: STAFF,
  params: idParams,
  body: productInputSchema,
  returns: "AdminProductDto",
  handler: async ({ body, params, user }) => {
    const p = await db
      .$transaction(async (tx) => {
        const current = await tx.product.findUnique({ where: { id: params.id }, include: { variants: true } });
        if (!current) throw notFound("Product");
        await requireCategory(body.categoryId, tx);
        const owned = new Set(current.variants.map((v) => v.id));
        const kept = body.variants.flatMap((v) => (v.id ? [v.id] : []));
        if (kept.some((id) => !owned.has(id))) throw notFound("Variant");

        await tx.variant.deleteMany({ where: { productId: params.id, id: { notIn: kept } } });
        for (const [i, v] of body.variants.entries()) {
          if (!v.id) {
            await tx.variant.create({ data: { ...variantData(v, i), productId: params.id, stock: v.stock } });
            continue;
          }
          const delta = v.stockWas === undefined ? null : v.stock - v.stockWas;
          if (delta !== null && delta < 0) {
            const { count } = await tx.variant.updateMany({ where: { id: v.id, stock: { gte: -delta } }, data: { stock: { increment: delta } } });
            if (!count) throw conflict(`Stock of ${v.sku} changed while you were editing. Reload the page and try again.`);
            await tx.variant.update({ where: { id: v.id }, data: variantData(v, i) });
          } else {
            await tx.variant.update({
              where: { id: v.id },
              data: { ...variantData(v, i), stock: delta === null ? v.stock : { increment: delta } },
            });
          }
        }
        await tx.productImage.deleteMany({ where: { productId: params.id } });
        const updated = await tx.product.update({
          where: { id: params.id },
          data: { ...productData(body), images: { create: imageData(body.images) } },
          include: productInclude,
        });
        await audit(
          {
            action: "product.updated",
            actorId: user.id,
            targetType: "Product",
            targetId: params.id,
            meta: { name: updated.name, priceBefore: current.price, priceAfter: updated.price },
          },
          tx,
        );
        return updated;
      })
      .catch(productClash);
    await clearCatalogCache();
    return toAdminProduct(p);
  },
});
route({
  method: "delete",
  path: "/admin/products/:id",
  tag,
  summary: "Delete a product that has never been ordered",
  access: STAFF,
  params: idParams,
  handler: async ({ params, user }) => {
    await db.$transaction(async (tx) => {
      const p = await tx.product.findUnique({ where: { id: params.id } });
      if (!p) throw notFound("Product");
      if (await tx.orderItem.findFirst({ where: { productId: p.id } }))
        throw conflict("This product has been ordered, so it can't be deleted. Hide it from the shop instead.");
      await tx.product.delete({ where: { id: p.id } });
      await audit({ action: "product.deleted", actorId: user.id, targetType: "Product", targetId: p.id, meta: { name: p.name } }, tx);
    });
    await clearCatalogCache();
  },
});

// ---------- categories ----------
const categoryClash = uniqueOr("That web address is already used by another category.", "slug");

route({
  method: "get",
  path: "/admin/categories",
  tag,
  summary: "All categories",
  access: STAFF,
  returns: "CategoryDto[]",
  handler: listCategories,
});
route({
  method: "post",
  path: "/admin/categories",
  tag,
  summary: "Add a category",
  access: STAFF,
  body: categoryInputSchema,
  status: 201,
  handler: async ({ body, user }) => {
    const c = await db.category.create({ data: body }).catch(categoryClash);
    await audit({ action: "category.created", actorId: user.id, targetType: "Category", targetId: c.id, meta: { name: c.name } });
    await clearCatalogCache();
    return c;
  },
});
route({
  method: "put",
  path: "/admin/categories/:id",
  tag,
  summary: "Edit a category",
  access: STAFF,
  params: idParams,
  body: categoryInputSchema,
  handler: async ({ body, params, user }) => {
    if (!(await db.category.findUnique({ where: { id: params.id } }))) throw notFound("Category");
    const c = await db.category.update({ where: { id: params.id }, data: body }).catch(categoryClash);
    await audit({ action: "category.updated", actorId: user.id, targetType: "Category", targetId: c.id, meta: { name: c.name } });
    await clearCatalogCache();
    return c;
  },
});
route({
  method: "delete",
  path: "/admin/categories/:id",
  tag,
  summary: "Delete an empty category",
  access: STAFF,
  params: idParams,
  handler: async ({ params, user }) => {
    const c = await db.category.findUnique({ where: { id: params.id }, include: { _count: { select: { products: true } } } });
    if (!c) throw notFound("Category");
    if (c._count.products) throw conflict("Move this category's products somewhere else before deleting it.");
    await db.category.delete({ where: { id: c.id } });
    await audit({ action: "category.deleted", actorId: user.id, targetType: "Category", targetId: c.id, meta: { name: c.name } });
    await clearCatalogCache();
  },
});

// ---------- coupons ----------
const toCoupon = ({ createdAt: _, ...c }: Coupon): CouponDto => ({
  ...c,
  startsAt: c.startsAt.toISOString(),
  endsAt: c.endsAt.toISOString(),
});
const couponClash = uniqueOr("That code is already in use.", "code");

route({
  method: "get",
  path: "/admin/coupons",
  tag,
  summary: "All coupons",
  access: STAFF,
  query: adminListQuery,
  returns: "ApiPage<CouponDto>",
  handler: async ({ query }) => {
    const [rows, total] = await Promise.all([
      db.coupon.findMany({ orderBy: { createdAt: "desc" }, ...skipTake(query) }),
      db.coupon.count(),
    ]);
    return paged(rows.map(toCoupon), total, query);
  },
});
route({
  method: "post",
  path: "/admin/coupons",
  tag,
  summary: "Add a coupon",
  access: STAFF,
  body: couponInputSchema,
  status: 201,
  returns: "CouponDto",
  handler: async ({ body, user }) => {
    const c = await db.coupon.create({ data: body }).catch(couponClash);
    await audit({ action: "coupon.created", actorId: user.id, targetType: "Coupon", targetId: c.id, meta: { code: c.code } });
    return toCoupon(c);
  },
});
route({
  method: "put",
  path: "/admin/coupons/:id",
  tag,
  summary: "Edit a coupon",
  access: STAFF,
  params: idParams,
  body: couponInputSchema,
  returns: "CouponDto",
  handler: async ({ body, params, user }) => {
    const current = await db.coupon.findUnique({ where: { id: params.id } });
    if (!current) throw notFound("Coupon");
    if (body.usageLimit !== null && body.usageLimit < current.usedCount) {
      const message = `Already used ${current.usedCount} times, so the limit can't be lower than that.`;
      throw conflict(message, { usageLimit: message });
    }
    const c = await db.coupon.update({ where: { id: params.id }, data: body }).catch(couponClash);
    await audit({ action: "coupon.updated", actorId: user.id, targetType: "Coupon", targetId: c.id, meta: { code: c.code } });
    return toCoupon(c);
  },
});
route({
  method: "delete",
  path: "/admin/coupons/:id",
  tag,
  summary: "Delete a coupon that was never used",
  access: STAFF,
  params: idParams,
  handler: async ({ params, user }) => {
    const c = await db.coupon.findUnique({ where: { id: params.id } });
    if (!c) throw notFound("Coupon");
    if (c.usedCount) throw conflict("This coupon has been used. Turn it off instead of deleting it.");
    await db.coupon.delete({ where: { id: c.id } });
    await audit({ action: "coupon.deleted", actorId: user.id, targetType: "Coupon", targetId: c.id, meta: { code: c.code } });
  },
});

// ---------- orders ----------
const customer = { select: { id: true, name: true, email: true } } as const;

async function adminOrder(id: string): Promise<AdminOrderDto> {
  const o = await db.order.findUnique({ where: { id }, include: { ...orderInclude, user: customer } });
  if (!o) throw notFound("Order");
  return { ...toDetail(o), customer: o.user };
}
route({
  method: "get",
  path: "/admin/orders",
  tag,
  summary: "All orders",
  access: STAFF,
  query: adminOrderQuery,
  returns: "ApiPage<AdminOrderRowDto>",
  handler: async ({ query }) => {
    const where: Prisma.OrderWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.q && { OR: [{ number: contains(query.q) }, { shipPhone: contains(query.q) }, { user: { email: contains(query.q) } }] }),
    };
    const [rows, total] = await Promise.all([
      db.order.findMany({ where, include: { ...summaryInclude, user: customer }, orderBy: { createdAt: "desc" }, ...skipTake(query) }),
      db.order.count({ where }),
    ]);
    return paged(
      rows.map((o): AdminOrderRowDto => ({ ...toSummary(o), customer: { name: o.user.name, email: o.user.email } })),
      total,
      query,
    );
  },
});
route({
  method: "get",
  path: "/admin/orders/:id",
  tag,
  summary: "One order",
  access: STAFF,
  params: idParams,
  returns: "AdminOrderDto",
  handler: ({ params }) => adminOrder(params.id),
});
route({
  method: "patch",
  path: "/admin/orders/:id/status",
  tag,
  summary: "Move an order to its next status",
  access: STAFF,
  params: idParams,
  body: orderStatusSchema,
  returns: "AdminOrderDto",
  handler: async ({ params, body, user }) => {
    const o = await db.order.findUnique({ where: { id: params.id }, include: { user: customer } });
    if (!o) throw notFound("Order");
    if (!ORDER_TRANSITIONS[o.status].includes(body.status))
      throw new AppError(409, "INVALID_TRANSITION", `A ${o.status.toLowerCase()} order can't become ${body.status.toLowerCase()}.`);
    await db.$transaction(async (tx) => {
      await transition(o, body.status, body.note || null, tx);
      await audit(
        { action: "order.status_changed", actorId: user.id, targetType: "Order", targetId: o.id, meta: { number: o.number, from: o.status, to: body.status } },
        tx,
      );
    });
    mailer.orderStatus(o.user.email, o, body.status);
    if (body.status === "CANCELLED") await clearCatalogCache();
    return adminOrder(o.id);
  },
});

// ---------- users ----------
route({
  method: "get",
  path: "/admin/users",
  tag,
  summary: "All accounts",
  access: STAFF,
  query: adminUserQuery,
  returns: "ApiPage<AdminUserDto>",
  handler: async ({ query }) => {
    const where: Prisma.UserWhereInput = {
      ...(query.role && { role: query.role }),
      ...(query.q && { OR: [{ name: contains(query.q) }, { email: contains(query.q) }] }),
    };
    const [rows, total] = await Promise.all([
      db.user.findMany({
        where,
        // Password hashes and token counters are never even loaded here.
        select: {
          id: true, name: true, email: true, role: true, emailVerifiedAt: true, blockedAt: true, createdAt: true,
          _count: { select: { orders: true } },
        },
        orderBy: { createdAt: "desc" },
        ...skipTake(query),
      }),
      db.user.count({ where }),
    ]);
    return paged(
      rows.map(
        (u): AdminUserDto => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          emailVerified: u.emailVerifiedAt !== null,
          blocked: u.blockedAt !== null,
          orderCount: u._count.orders,
          createdAt: u.createdAt.toISOString(),
        }),
      ),
      total,
      query,
    );
  },
});
async function targetUser(id: string, actor: { id: string }) {
  if (id === actor.id) throw forbidden("You can't change your own access.");
  const target = await db.user.findUnique({ where: { id } });
  if (!target) throw notFound("User");
  return target;
}
route({
  method: "patch",
  path: "/admin/users/:id/blocked",
  tag,
  summary: "Block or unblock an account. Admins can only block customers",
  access: STAFF,
  params: idParams,
  body: userBlockSchema,
  handler: async ({ params, body, user }) => {
    const target = await targetUser(params.id, user);
    if (target.role !== "CUSTOMER" && user.role !== "SUPER_ADMIN") throw forbidden("Only a super admin can block staff.");
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { blockedAt: body.blocked ? new Date() : null } });
      if (body.blocked) await revokeAllSessions(target.id, tx);
      await audit({ action: body.blocked ? "user.blocked" : "user.unblocked", actorId: user.id, targetType: "User", targetId: target.id }, tx);
    });
  },
});
route({
  method: "patch",
  path: "/admin/users/:id/role",
  tag,
  summary: "Change someone's role",
  access: ["SUPER_ADMIN"],
  params: idParams,
  body: userRoleSchema,
  handler: async ({ params, body, user }) => {
    const target = await targetUser(params.id, user);
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: target.id }, data: { role: body.role } });
      await audit(
        { action: "user.role_changed", actorId: user.id, targetType: "User", targetId: target.id, meta: { from: target.role, to: body.role } },
        tx,
      );
    });
  },
});

// ---------- reviews ----------
route({
  method: "get",
  path: "/admin/reviews",
  tag,
  summary: "Latest reviews",
  access: STAFF,
  query: adminListQuery,
  returns: "ApiPage<AdminReviewDto>",
  handler: async ({ query }) => {
    const [rows, total] = await Promise.all([
      db.review.findMany({
        include: { user: { select: { name: true } }, product: { select: { name: true, slug: true } } },
        orderBy: { createdAt: "desc" },
        ...skipTake(query),
      }),
      db.review.count(),
    ]);
    return paged(
      rows.map(
        (r): AdminReviewDto => ({
          id: r.id, rating: r.rating, title: r.title, body: r.body,
          author: r.user.name, createdAt: r.createdAt.toISOString(), product: r.product,
        }),
      ),
      total,
      query,
    );
  },
});
route({
  method: "delete",
  path: "/admin/reviews/:id",
  tag,
  summary: "Remove a review",
  access: STAFF,
  params: idParams,
  handler: async ({ params, user }) => {
    await db.$transaction(async (tx) => {
      const r = await tx.review.findUnique({ where: { id: params.id } });
      if (!r) throw notFound("Review");
      await tx.review.delete({ where: { id: r.id } });
      await refreshRating(r.productId, tx);
      await audit({ action: "review.deleted", actorId: user.id, targetType: "Review", targetId: r.id, meta: { title: r.title } }, tx);
    });
    await clearCatalogCache();
  },
});

// ---------- insight ----------
route({
  method: "get",
  path: "/admin/analytics",
  tag,
  summary: "Sales figures. Cancelled orders are left out of revenue",
  access: STAFF,
  query: analyticsQuery,
  returns: "AnalyticsDto",
  handler: async ({ query }): Promise<AnalyticsDto> => {
    const { days } = query;
    // Days follow the shop's clock (Dhaka), not the server's.
    const daily = await db.$queryRaw<{ date: string; revenue: number; orders: number }[]>`
      WITH d AS (
        SELECT generate_series((now() AT TIME ZONE 'Asia/Dhaka')::date - ${days - 1}::int, (now() AT TIME ZONE 'Asia/Dhaka')::date, '1 day')::date AS day
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date, coalesce(sum(o."total"), 0)::float8 AS revenue, count(o."id")::int AS orders
      FROM d LEFT JOIN "Order" o
        ON o."status" <> 'CANCELLED'
       AND o."createdAt" >= (d.day::timestamp AT TIME ZONE 'Asia/Dhaka')
       AND o."createdAt" < ((d.day + 1)::timestamp AT TIME ZONE 'Asia/Dhaka')
      GROUP BY d.day ORDER BY d.day`;
    const since = new Date(`${daily[0]!.date}T00:00:00+06:00`);
    const [topProducts, byStatus, lowStock, newCustomers] = await Promise.all([
      db.$queryRaw<{ name: string; units: number; revenue: number }[]>`
        SELECT i."name", sum(i."quantity")::int AS units, sum(i."lineTotal")::float8 AS revenue
        FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
        WHERE o."status" <> 'CANCELLED' AND o."createdAt" >= ${since}
        GROUP BY i."name" ORDER BY revenue DESC LIMIT 5`,
      db.order.groupBy({ by: ["status"], _count: true, where: { createdAt: { gte: since } } }),
      db.variant.findMany({
        where: { stock: { lte: LOW_STOCK_THRESHOLD }, product: { isActive: true } },
        orderBy: { stock: "asc" },
        take: 8,
        include: { product: { select: { name: true } } },
      }),
      db.user.count({ where: { role: "CUSTOMER", emailVerifiedAt: { not: null }, createdAt: { gte: since } } }),
    ]);
    const revenue = daily.reduce((n, d) => n + d.revenue, 0);
    const orders = daily.reduce((n, d) => n + d.orders, 0);
    return {
      days,
      revenue,
      orders,
      averageOrder: orders ? Math.round(revenue / orders) : 0,
      newCustomers,
      daily,
      topProducts,
      ordersByStatus: ORDER_STATUSES.map((status) => ({ status, count: byStatus.find((s) => s.status === status)?._count ?? 0 })),
      lowStock: lowStock.map((v) => ({ productId: v.productId, name: v.product.name, sku: v.sku, stock: v.stock })),
    };
  },
});
route({
  method: "get",
  path: "/admin/audit-log",
  tag,
  summary: "Who changed what, plus security alerts",
  access: ["SUPER_ADMIN"],
  query: adminListQuery,
  returns: "ApiPage<AuditEntryDto>",
  handler: async ({ query }) => {
    const [rows, total] = await Promise.all([
      db.auditLog.findMany({ include: { actor: { select: { email: true } } }, orderBy: { createdAt: "desc" }, ...skipTake(query) }),
      db.auditLog.count(),
    ]);
    return paged(
      rows.map(
        (r): AuditEntryDto => ({
          id: r.id, action: r.action, severity: r.severity, actor: r.actor?.email ?? null,
          targetType: r.targetType, targetId: r.targetId, createdAt: r.createdAt.toISOString(),
        }),
      ),
      total,
      query,
    );
  },
});
