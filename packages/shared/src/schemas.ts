import { z } from "zod";
import {
  MAX_CART_LINES,
  MAX_QTY_PER_LINE,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PRODUCT_SORTS,
  ROLES,
} from "./constants.js";

/* Every object is strict: unknown keys are rejected, which blocks mass assignment. */

// ---------- building blocks ----------
export const idSchema = z.uuid();
export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address").max(254));
export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128, "Use 128 characters or fewer")
  .regex(/[a-z]/, "Add a lowercase letter")
  .regex(/[A-Z]/, "Add an uppercase letter")
  .regex(/\d/, "Add a number");
const noControlChars = /^[^\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]*$/;
const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min === 1 ? "This is required" : `Use at least ${min} characters`)
    .max(max, `Use ${max} characters or fewer`)
    .regex(noControlChars, "Remove unsupported characters");
const money = z.number().int().min(0).max(100_000_000);
const page = z.coerce.number().int().min(1).max(10_000).default(1);
const pageSize = (d: number, max = 60) => z.coerce.number().int().min(1).max(max).default(d);
const imageUrl = z
  .string()
  .trim()
  .max(500)
  .regex(/^(https:\/\/[^\s"'<>]+|\/(?!\/)[^\s"'<>]*)$/, "Use an https:// image address");

export const idParams = z.strictObject({ id: idSchema });
export const slugParams = z.strictObject({ slug: slugSchema });

// ---------- auth ----------
export const registerSchema = z.strictObject({
  name: text(2, 80),
  email: emailSchema,
  password: passwordSchema,
});
export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, "Enter your password").max(128),
});
export const tokenSchema = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "This link isn't valid") });
/** The password is asked for again so a link can't activate an account someone else set up with your address. */
export const verifyEmailSchema = tokenSchema.extend({ password: z.string().min(1, "Enter your password").max(128) });
export const emailOnlySchema = z.strictObject({ email: emailSchema });
export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema });
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, "Enter your current password").max(128),
  newPassword: passwordSchema,
});
export const updateProfileSchema = z.strictObject({ name: text(2, 80) });

// ---------- catalog ----------
export const productListQuery = z.strictObject({
  page,
  pageSize: pageSize(12),
  q: z.string().trim().max(100).optional(),
  category: slugSchema.optional(),
  minPrice: z.coerce.number().int().min(0).max(100_000_000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(100_000_000).optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  inStock: z.enum(["true", "false"]).optional(),
  onSale: z.enum(["true", "false"]).optional(),
  sort: z.enum(PRODUCT_SORTS).default("relevance"),
});
export const reviewListQuery = z.strictObject({ page, pageSize: pageSize(5) });
export const reviewSchema = z.strictObject({
  rating: z.number().int().min(1, "Choose a rating").max(5),
  title: text(2, 100),
  body: text(10, 2000),
});

// ---------- cart & checkout ----------
export const cartLineSchema = z.strictObject({
  variantId: idSchema,
  quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});
export const setQuantitySchema = z.strictObject({ quantity: z.number().int().min(0).max(MAX_QTY_PER_LINE) });
export const variantParams = z.strictObject({ variantId: idSchema });
export const mergeCartSchema = z.strictObject({ items: z.array(cartLineSchema).max(MAX_CART_LINES) });
export const couponCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z0-9-]{3,30}$/, "Coupon codes use letters, numbers and hyphens"));
/** Price a guest cart. Only ids and quantities are accepted; prices always come from the database. */
export const quoteSchema = z.strictObject({
  items: z.array(cartLineSchema).max(MAX_CART_LINES),
  couponCode: couponCodeSchema.optional(),
});
export const cartQuery = z.strictObject({ coupon: couponCodeSchema.optional() });

export const addressSchema = z.strictObject({
  fullName: text(2, 80),
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+?880|0)1[3-9]\d{8}$/, "Enter a Bangladeshi mobile number, like 01712345678"),
  line1: text(5, 160),
  line2: z.string().trim().max(160).regex(noControlChars).optional(),
  city: text(2, 60),
  postcode: z.string().trim().regex(/^\d{4}$/, "Enter a 4-digit postcode"),
});
export const saveAddressSchema = addressSchema.extend({ isDefault: z.boolean().optional() });

export const checkoutSchema = z.strictObject({
  addressId: idSchema,
  paymentMethod: z.enum(PAYMENT_METHODS),
  couponCode: couponCodeSchema.optional(),
  note: z.string().trim().max(500).regex(noControlChars).optional(),
  /** Total the shopper saw. If the server's own total differs, the order is refused, never charged differently. */
  expectedTotal: money,
  /** Generated once per checkout attempt so a retry can't create a second order. */
  idempotencyKey: idSchema,
});
export const orderListQuery = z.strictObject({ page, pageSize: pageSize(10) });
export const wishlistSchema = z.strictObject({ productId: idSchema });
export const productIdParams = z.strictObject({ productId: idSchema });

// ---------- admin ----------
const isoDate = z.iso.datetime({ offset: true });

export const variantInputSchema = z.strictObject({
  id: idSchema.optional(),
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.string().regex(/^[A-Z0-9-]{2,40}$/, "Use letters, numbers and hyphens")),
  size: z.string().trim().max(30).nullable(),
  color: z.string().trim().max(30).nullable(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex color like #23307A").nullable(),
  /** Added on top of the product price, e.g. for larger sizes. */
  priceAdjustment: money,
  stock: z.number().int().min(0).max(1_000_000),
  /** Stock when the form was opened. The API applies the difference, so sales made meanwhile aren't lost. */
  stockWas: z.number().int().min(0).optional(),
});
export const productImageSchema = z.strictObject({
  url: imageUrl,
  alt: text(3, 160),
  /** Ties the picture to a variant color so the gallery follows the shopper's choice. */
  color: z.string().trim().max(30).nullable(),
});
const productFields = z.strictObject({
  name: text(2, 120),
  slug: slugSchema,
  description: text(20, 5000),
  categoryId: idSchema,
  price: money.min(1),
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  salePercent: z.number().int().min(1).max(90).nullable(),
  saleStartsAt: isoDate.nullable(),
  saleEndsAt: isoDate.nullable(),
  images: z.array(productImageSchema).min(1, "Add at least one image").max(12),
  variants: z.array(variantInputSchema).min(1, "Add at least one variant").max(60),
});
export const productInputSchema = productFields.superRefine((p, ctx) => {
  if (p.salePercent !== null) {
    if (!p.saleStartsAt) ctx.addIssue({ code: "custom", path: ["saleStartsAt"], message: "Choose when the sale starts" });
    if (!p.saleEndsAt) ctx.addIssue({ code: "custom", path: ["saleEndsAt"], message: "Choose when the sale ends" });
    if (p.saleStartsAt && p.saleEndsAt && Date.parse(p.saleStartsAt) >= Date.parse(p.saleEndsAt))
      ctx.addIssue({ code: "custom", path: ["saleEndsAt"], message: "The sale must end after it starts" });
  }
  const skus = new Set<string>();
  const options = new Set<string>();
  p.variants.forEach((v, i) => {
    const option = JSON.stringify([v.size, v.color]);
    if (skus.has(v.sku)) ctx.addIssue({ code: "custom", path: ["variants", i, "sku"], message: "This SKU is used twice" });
    if (options.has(option))
      ctx.addIssue({ code: "custom", path: ["variants", i, "size"], message: "This size and color is listed twice" });
    skus.add(v.sku);
    options.add(option);
  });
});
export const categoryInputSchema = z.strictObject({
  name: text(2, 60),
  slug: slugSchema,
  description: z.string().trim().max(300),
  imageUrl: imageUrl.nullable(),
  isFeatured: z.boolean(),
  sortOrder: z.number().int().min(0).max(1000),
});
export const couponInputSchema = z
  .strictObject({
    code: couponCodeSchema,
    type: z.enum(["PERCENT", "FIXED"]),
    /** Percent (1-90) or an amount in paisa. */
    value: z.number().int().min(1).max(100_000_000),
    minSubtotal: money,
    maxDiscount: money.min(1).nullable(),
    startsAt: isoDate,
    endsAt: isoDate,
    usageLimit: z.number().int().min(1).max(1_000_000).nullable(),
    perUserLimit: z.number().int().min(1).max(1000),
    isActive: z.boolean(),
  })
  .superRefine((c, ctx) => {
    if (c.type === "PERCENT" && c.value > 90)
      ctx.addIssue({ code: "custom", path: ["value"], message: "Percentage must be 90 or less" });
    if (Date.parse(c.startsAt) >= Date.parse(c.endsAt))
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "The coupon must end after it starts" });
  });

export const adminProductQuery = z.strictObject({
  page,
  pageSize: pageSize(20, 100),
  q: z.string().trim().max(100).optional(),
  stock: z.enum(["low"]).optional(),
});
export const adminListQuery = z.strictObject({ page, pageSize: pageSize(20, 100) });
export const adminOrderQuery = z.strictObject({
  page,
  pageSize: pageSize(20, 100),
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
});
export const adminUserQuery = z.strictObject({
  page,
  pageSize: pageSize(20, 100),
  q: z.string().trim().max(100).optional(),
  role: z.enum(ROLES).optional(),
});
export const orderStatusSchema = z.strictObject({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(300).optional(),
});
export const userRoleSchema = z.strictObject({ role: z.enum(ROLES) });
export const userBlockSchema = z.strictObject({ blocked: z.boolean() });
export const analyticsQuery = z.strictObject({ days: z.coerce.number().int().min(7).max(90).default(30) });

// ---------- inferred input types ----------
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ProductListQuery = z.infer<typeof productListQuery>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type CartLineInput = z.infer<typeof cartLineSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type SaveAddressInput = z.infer<typeof saveAddressSchema>;
export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type ProductInput = z.infer<typeof productInputSchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CouponInput = z.infer<typeof couponInputSchema>;
