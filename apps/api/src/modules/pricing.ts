import {
  type CartDto,
  type CartLineDto,
  type CartLineInput,
  FREE_SHIPPING_THRESHOLD,
  MAX_QTY_PER_LINE,
  SHIPPING_FEE,
  applyPercentOff,
  formatMoney,
} from "@repo/shared";
import type { Coupon, Product } from "../generated/prisma/client.js";
import { type Prisma, type Tx, db } from "../lib/db.js";

type SaleFields = Pick<Product, "price" | "salePercent" | "saleStartsAt" | "saleEndsAt">;

export function priceOf(p: SaleFields, adjustment = 0, now = new Date()) {
  const full = p.price + adjustment;
  const live = p.salePercent !== null && p.saleStartsAt !== null && p.saleEndsAt !== null && p.saleStartsAt <= now && now < p.saleEndsAt;
  return live
    ? { price: applyPercentOff(full, p.salePercent!), compareAt: full, saleEndsAt: p.saleEndsAt!.toISOString() }
    : { price: full, compareAt: null, saleEndsAt: null };
}

export const imageFor = (images: { url: string; color: string | null }[], color: string | null) =>
  (images.find((i) => color !== null && i.color === color) ?? images[0])?.url ?? null;

/** Checks a coupon against the live database. Returns the discount, or why it can't be used. */
async function evaluateCoupon(
  coupon: Coupon | null,
  subtotal: number,
  userId: string | null,
  tx: Tx,
): Promise<{ discount: number; message: string | null }> {
  const no = (message: string) => ({ discount: 0, message });
  const now = new Date();
  if (!coupon?.isActive || coupon.startsAt > now) return no("This coupon code isn't valid.");
  if (coupon.endsAt <= now) return no("This coupon has expired.");
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return no("This coupon has been fully used.");
  if (subtotal < coupon.minSubtotal) return no(`Spend ${formatMoney(coupon.minSubtotal)} or more to use this coupon.`);
  if (userId && (await tx.couponRedemption.count({ where: { couponId: coupon.id, userId } })) >= coupon.perUserLimit)
    return no("You've already used this coupon.");
  const raw = coupon.type === "PERCENT" ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
  return { discount: Math.min(raw, coupon.maxDiscount ?? raw, subtotal), message: null };
}

export const variantInclude = {
  product: { include: { images: { orderBy: { sortOrder: "asc" } } } },
} satisfies Prisma.VariantInclude;

/**
 * The only place totals are worked out. Takes ids and quantities, reads prices, stock and
 * coupons from the database. Used for guest quotes, the saved cart and checkout alike.
 */
export async function priceCart(
  items: CartLineInput[],
  opts: { couponCode?: string | undefined; userId?: string | undefined; tx?: Tx } = {},
): Promise<CartDto> {
  const tx = opts.tx ?? db;
  const wanted = new Map<string, number>();
  for (const i of items)
    wanted.set(i.variantId, Math.min(MAX_QTY_PER_LINE, (wanted.get(i.variantId) ?? 0) + i.quantity));

  const variants = await tx.variant.findMany({ where: { id: { in: [...wanted.keys()] } }, include: variantInclude });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const now = new Date();
  const lines: CartLineDto[] = [];
  for (const [variantId, quantity] of wanted) {
    const v = byId.get(variantId);
    if (!v) continue; // the variant was deleted
    const { price, compareAt } = priceOf(v.product, v.priceAdjustment, now);
    lines.push({
      variantId,
      productId: v.productId,
      name: v.product.name,
      slug: v.product.slug,
      size: v.size,
      color: v.color,
      imageUrl: imageFor(v.product.images, v.color),
      quantity,
      available: v.product.isActive ? Math.min(v.stock, MAX_QTY_PER_LINE) : 0,
      unitPrice: price,
      compareAt,
      lineTotal: price * quantity,
    });
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
  let discount = 0;
  let coupon: CartDto["coupon"] = null;
  if (opts.couponCode) {
    const row = await tx.coupon.findUnique({ where: { code: opts.couponCode } });
    const r = await evaluateCoupon(row, subtotal, opts.userId ?? null, tx);
    discount = r.discount;
    coupon = { code: opts.couponCode, applied: r.message === null, message: r.message };
  }
  const shipping = lines.length === 0 || subtotal - discount >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  return {
    lines,
    subtotal,
    discount,
    shipping,
    total: subtotal - discount + shipping,
    coupon,
    hasStockIssue: lines.some((l) => l.quantity > l.available),
  };
}
