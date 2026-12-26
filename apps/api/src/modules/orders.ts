import { randomInt } from "node:crypto";
import {
  CUSTOMER_CANCELLABLE,
  type CheckoutInput,
  type OrderDetailDto,
  type OrderStatus,
  type OrderSummaryDto,
  checkoutSchema,
  idParams,
  orderListQuery,
} from "@repo/shared";
import { type Prisma, type Tx, db, isUniqueViolation } from "../lib/db.js";
import { AppError, notFound } from "../lib/errors.js";
import { paged, route } from "../lib/http.js";
import { mailer } from "../lib/mailer.js";
import { clearCatalogCache } from "../lib/redis.js";
import { cartItems } from "./cart.js";
import { priceCart } from "./pricing.js";

const tag = "Orders";

export const orderInclude = {
  items: { include: { product: { select: { slug: true, isActive: true } } } },
  events: { orderBy: { createdAt: "asc" } },
} satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export const summaryInclude = { items: { select: { quantity: true } } } satisfies Prisma.OrderInclude;
type SummaryRow = Prisma.OrderGetPayload<{ include: typeof summaryInclude }>;

export const toSummary = (o: SummaryRow): OrderSummaryDto => ({
  id: o.id,
  number: o.number,
  status: o.status,
  paymentStatus: o.paymentStatus,
  total: o.total,
  itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
  createdAt: o.createdAt.toISOString(),
});
export const toDetail = (o: OrderRow): OrderDetailDto => ({
  ...toSummary(o),
  paymentMethod: o.paymentMethod,
  subtotal: o.subtotal,
  discount: o.discount,
  shipping: o.shipping,
  couponCode: o.couponCode,
  note: o.note,
  address: {
    fullName: o.shipName,
    phone: o.shipPhone,
    line1: o.shipLine1,
    line2: o.shipLine2,
    city: o.shipCity,
    postcode: o.shipPostcode,
  },
  items: o.items.map((i) => ({
    id: i.id,
    name: i.name,
    slug: i.product?.isActive ? i.product.slug : null,
    sku: i.sku,
    size: i.size,
    color: i.color,
    imageUrl: i.imageUrl,
    quantity: i.quantity,
    unitPrice: i.unitPrice,
    lineTotal: i.lineTotal,
  })),
  events: o.events.map((e) => ({ status: e.status, note: e.note, createdAt: e.createdAt.toISOString() })),
});

/** Random, so order numbers don't reveal how many orders the shop gets. No look-alike characters. */
function orderNumber() {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const s = Array.from({ length: 8 }, () => chars[randomInt(chars.length)]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

async function placeOrder(userId: string, input: CheckoutInput) {
  return db.$transaction(async (tx) => {
    // One checkout at a time per cart: a double click waits here, then finds the cart empty.
    await tx.$queryRaw`SELECT 1 FROM "Cart" WHERE "userId" = ${userId}::uuid FOR UPDATE`;
    const repeat = await tx.order.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: input.idempotencyKey } },
      include: orderInclude,
    });
    if (repeat) return { order: repeat, created: false };

    // Locking the coupon row makes its usage limits exact under parallel checkouts.
    if (input.couponCode) await tx.$queryRaw`SELECT 1 FROM "Coupon" WHERE "code" = ${input.couponCode} FOR UPDATE`;

    const address = await tx.address.findFirst({ where: { id: input.addressId, userId } });
    if (!address) throw notFound("Address");
    const quote = await priceCart(await cartItems(userId, tx), { couponCode: input.couponCode, userId, tx });
    if (quote.lines.length === 0) throw new AppError(409, "CART_EMPTY", "Your cart is empty.");
    if (quote.coupon && !quote.coupon.applied)
      throw new AppError(409, "COUPON_INVALID", quote.coupon.message ?? "This coupon can't be used.", { details: quote });
    const short = quote.lines.find((l) => l.quantity > l.available);
    const outOfStock = (name: string) =>
      new AppError(409, "OUT_OF_STOCK", `There isn't enough stock left of ${name}. Update your cart to continue.`);
    if (short) throw outOfStock(short.name);
    if (quote.total !== input.expectedTotal)
      throw new AppError(409, "PRICE_CHANGED", "Prices changed while you were checking out. Review the new total.", { details: quote });

    // Conditional updates, always in the same order so two checkouts can't deadlock.
    for (const line of [...quote.lines].sort((a, b) => a.variantId.localeCompare(b.variantId))) {
      const { count } = await tx.variant.updateMany({
        where: { id: line.variantId, stock: { gte: line.quantity } },
        data: { stock: { decrement: line.quantity } },
      });
      if (count === 0) throw outOfStock(line.name);
    }
    const perProduct = new Map<string, number>();
    for (const l of quote.lines) perProduct.set(l.productId, (perProduct.get(l.productId) ?? 0) + l.quantity);
    for (const [id, n] of [...perProduct].sort(([a], [b]) => a.localeCompare(b)))
      await tx.product.update({ where: { id }, data: { soldCount: { increment: n } } });

    const skus = new Map(
      (await tx.variant.findMany({ where: { id: { in: quote.lines.map((l) => l.variantId) } } })).map((v) => [v.id, v.sku]),
    );
    const order = await tx.order.create({
      data: {
        number: orderNumber(),
        userId,
        idempotencyKey: input.idempotencyKey,
        paymentMethod: input.paymentMethod,
        subtotal: quote.subtotal,
        discount: quote.discount,
        shipping: quote.shipping,
        total: quote.total,
        couponCode: quote.coupon?.code ?? null,
        note: input.note || null,
        shipName: address.fullName,
        shipPhone: address.phone,
        shipLine1: address.line1,
        shipLine2: address.line2,
        shipCity: address.city,
        shipPostcode: address.postcode,
        items: {
          create: quote.lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            name: l.name,
            sku: skus.get(l.variantId) ?? "",
            size: l.size,
            color: l.color,
            imageUrl: l.imageUrl,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            lineTotal: l.lineTotal,
          })),
        },
        events: { create: { status: "PENDING" } },
      },
      include: orderInclude,
    });
    if (quote.coupon) {
      const coupon = await tx.coupon.update({ where: { code: quote.coupon.code }, data: { usedCount: { increment: 1 } } });
      await tx.couponRedemption.create({ data: { couponId: coupon.id, userId, orderId: order.id } });
    }
    await tx.cartItem.deleteMany({ where: { cart: { userId } } });
    return { order, created: true };
  });
}

/** Moves an order on, but only from the status the caller saw. Cancelling returns stock and the coupon. */
export async function transition(order: { id: string; status: OrderStatus }, to: OrderStatus, note: string | null, tx: Tx) {
  const { count } = await tx.order.updateMany({
    where: { id: order.id, status: order.status },
    data: { status: to, ...(to === "DELIVERED" && { paymentStatus: "PAID" as const }) },
  });
  if (!count) throw new AppError(409, "INVALID_TRANSITION", "This order was just updated by someone else. Reload and try again.");
  await tx.orderEvent.create({ data: { orderId: order.id, status: to, note } });
  if (to !== "CANCELLED") return;

  // Same lock order as checkout (coupon, variants, products), so the two can't deadlock.
  const redemption = await tx.couponRedemption.findUnique({ where: { orderId: order.id } });
  if (redemption) {
    await tx.couponRedemption.delete({ where: { id: redemption.id } });
    await tx.coupon.update({ where: { id: redemption.couponId }, data: { usedCount: { decrement: 1 } } });
  }
  const items = await tx.orderItem.findMany({ where: { orderId: order.id }, orderBy: { variantId: "asc" } });
  for (const i of items)
    if (i.variantId) await tx.variant.updateMany({ where: { id: i.variantId }, data: { stock: { increment: i.quantity } } });
  for (const i of [...items].sort((a, b) => (a.productId ?? "").localeCompare(b.productId ?? "")))
    if (i.productId) await tx.product.updateMany({ where: { id: i.productId }, data: { soldCount: { decrement: i.quantity } } });
}

route({
  method: "post",
  path: "/checkout",
  tag,
  summary: "Place an order from your saved cart. Prices, stock and coupon are recalculated on the server",
  access: "user",
  limit: "checkout",
  body: checkoutSchema,
  status: 201,
  returns: "OrderDetailDto",
  handler: async ({ user, body }) => {
    const { order, created } = await placeOrder(user.id, body).catch(async (err: unknown) => {
      if (!isUniqueViolation(err)) throw err;
      const existing = await db.order.findUnique({
        where: { userId_idempotencyKey: { userId: user.id, idempotencyKey: body.idempotencyKey } },
        include: orderInclude,
      });
      if (!existing) throw err;
      return { order: existing, created: false };
    });
    if (created) {
      mailer.orderPlaced(user.email, order);
      await clearCatalogCache();
    }
    return toDetail(order);
  },
});

route({
  method: "get",
  path: "/orders",
  tag,
  summary: "Your orders, newest first",
  access: "user",
  query: orderListQuery,
  returns: "ApiPage<OrderSummaryDto>",
  handler: async ({ user, query }) => {
    const where = { userId: user.id };
    const [rows, total] = await Promise.all([
      db.order.findMany({
        where,
        include: summaryInclude,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      db.order.count({ where }),
    ]);
    return paged(rows.map(toSummary), total, query);
  },
});

route({
  method: "get",
  path: "/orders/:id",
  tag,
  summary: "One of your orders",
  access: "user",
  params: idParams,
  returns: "OrderDetailDto",
  handler: async ({ user, params }) => {
    const order = await db.order.findFirst({ where: { id: params.id, userId: user.id }, include: orderInclude });
    if (!order) throw notFound("Order");
    return toDetail(order);
  },
});

route({
  method: "post",
  path: "/orders/:id/cancel",
  tag,
  summary: "Cancel an order that hasn't shipped",
  access: "user",
  params: idParams,
  returns: "OrderDetailDto",
  handler: async ({ user, params }) => {
    const order = await db.order.findFirst({ where: { id: params.id, userId: user.id } });
    if (!order) throw notFound("Order");
    if (!CUSTOMER_CANCELLABLE.includes(order.status))
      throw new AppError(409, "INVALID_TRANSITION", "This order can't be cancelled any more.");
    await db.$transaction((tx) => transition(order, "CANCELLED", "Cancelled by customer", tx));
    await clearCatalogCache();
    return toDetail(await db.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude }));
  },
});
