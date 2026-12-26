/** Placeholder brand. Change the store name here and it updates everywhere. */
export const STORE_NAME = "Moyna";
export const CURRENCY = "BDT";
export const COUNTRY = "BD";

/** All money is stored and sent as whole paisa (1 taka = 100 paisa). */
export const SHIPPING_FEE = 80_00;
export const FREE_SHIPPING_THRESHOLD = 3000_00;

export const API_PREFIX = "/api/v1";
export const CSRF_COOKIE = "csrf_token";
export const CSRF_HEADER = "x-csrf-token";

export const MAX_QTY_PER_LINE = 10;
export const MAX_CART_LINES = 50;
export const LOW_STOCK_THRESHOLD = 5;

export const ROLES = ["CUSTOMER", "ADMIN", "SUPER_ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Which status an order may move to next. Enforced by the API, reused by the admin UI. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};
export const CUSTOMER_CANCELLABLE: readonly OrderStatus[] = ["PENDING", "CONFIRMED"];

export const PAYMENT_METHODS = ["COD"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const PAYMENT_STATUSES = ["UNPAID", "PAID"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PRODUCT_SORTS = ["relevance", "newest", "price_asc", "price_desc", "rating", "popular"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHENTICATED",
  "INVALID_CREDENTIALS",
  "EMAIL_NOT_VERIFIED",
  "ACCOUNT_LOCKED",
  "ACCOUNT_BLOCKED",
  "INVALID_TOKEN",
  "TOKEN_REUSED",
  "CSRF_FAILED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "CART_EMPTY",
  "OUT_OF_STOCK",
  "PRICE_CHANGED",
  "COUPON_INVALID",
  "INVALID_TRANSITION",
  "PAYLOAD_TOO_LARGE",
  "INTERNAL_ERROR",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
