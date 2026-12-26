import type { ErrorCode, OrderStatus, PaymentMethod, PaymentStatus, Role } from "./constants.js";

/** Every successful response is `{ data }`, plus `meta` for paginated lists. */
export interface ApiSuccess<T, M = undefined> {
  data: T;
  meta?: M;
}
export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
export interface ApiPage<T> {
  data: T[];
  meta: PageMeta;
}
/** Every failed response has this shape. */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    /** Field path -> message, for validation errors. */
    fields?: Record<string, string>;
    details?: unknown;
    requestId?: string;
  };
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role;
}
export interface SessionDto {
  accessToken: string;
  user: UserDto;
}
export interface DeviceSessionDto {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string | null;
  isFeatured: boolean;
  sortOrder: number;
  productCount: number;
}
export interface PriceDto {
  /** What the shopper pays now. */
  price: number;
  /** Price before the flash sale, or null when there is no sale. */
  compareAt: number | null;
}
export interface ProductCardDto extends PriceDto {
  id: string;
  name: string;
  slug: string;
  category: { name: string; slug: string };
  image: { url: string; alt: string } | null;
  colors: { name: string; hex: string | null }[];
  ratingAvg: number;
  ratingCount: number;
  inStock: boolean;
  saleEndsAt: string | null;
}
export interface VariantDto extends PriceDto {
  id: string;
  sku: string;
  size: string | null;
  color: string | null;
  colorHex: string | null;
  /** Capped so shoppers can't read exact stock levels. */
  available: number;
}
export interface ProductDetailDto extends ProductCardDto {
  description: string;
  images: { url: string; alt: string; color: string | null }[];
  variants: VariantDto[];
  related: ProductCardDto[];
}
export interface HomeDto {
  categories: CategoryDto[];
  featured: ProductCardDto[];
  trending: ProductCardDto[];
  flashSale: ProductCardDto[];
}
export interface ReviewDto {
  id: string;
  rating: number;
  title: string;
  body: string;
  author: string;
  createdAt: string;
}
export interface ReviewEligibilityDto {
  canReview: boolean;
  reason: "OK" | "NOT_PURCHASED" | "ALREADY_REVIEWED";
}

export interface CartLineDto {
  variantId: string;
  productId: string;
  name: string;
  slug: string;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  quantity: number;
  /** Most of this item the shopper can order right now. 0 means unavailable. */
  available: number;
  unitPrice: number;
  compareAt: number | null;
  lineTotal: number;
}
export interface CartDto {
  lines: CartLineDto[];
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  coupon: { code: string; applied: boolean; message: string | null } | null;
  /** True when at least one line asks for more than is in stock. */
  hasStockIssue: boolean;
}

export interface AddressDto {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  postcode: string;
  isDefault: boolean;
}
export interface OrderSummaryDto {
  id: string;
  number: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  total: number;
  itemCount: number;
  createdAt: string;
}
export interface OrderDetailDto extends OrderSummaryDto {
  paymentMethod: PaymentMethod;
  subtotal: number;
  discount: number;
  shipping: number;
  couponCode: string | null;
  note: string | null;
  address: Omit<AddressDto, "id" | "isDefault">;
  items: {
    id: string;
    name: string;
    slug: string | null;
    sku: string;
    size: string | null;
    color: string | null;
    imageUrl: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  events: { status: OrderStatus; note: string | null; createdAt: string }[];
}

// ---------- admin ----------
export interface AdminProductRowDto {
  id: string;
  name: string;
  slug: string;
  category: string;
  price: number;
  isActive: boolean;
  isFeatured: boolean;
  onSale: boolean;
  stock: number;
  imageUrl: string | null;
}
export interface AdminProductDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  price: number;
  isActive: boolean;
  isFeatured: boolean;
  salePercent: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  images: { url: string; alt: string; color: string | null }[];
  variants: {
    id: string;
    sku: string;
    size: string | null;
    color: string | null;
    colorHex: string | null;
    priceAdjustment: number;
    stock: number;
  }[];
}
export interface CouponDto {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minSubtotal: number;
  maxDiscount: number | null;
  startsAt: string;
  endsAt: string;
  usageLimit: number | null;
  perUserLimit: number;
  usedCount: number;
  isActive: boolean;
}
export interface AdminOrderRowDto extends OrderSummaryDto {
  customer: { name: string; email: string };
}
export interface AdminOrderDto extends OrderDetailDto {
  customer: { id: string; name: string; email: string };
}
export interface AdminUserDto extends UserDto {
  emailVerified: boolean;
  blocked: boolean;
  orderCount: number;
  createdAt: string;
}
export interface AdminReviewDto extends ReviewDto {
  product: { name: string; slug: string };
}
export interface AuditEntryDto {
  id: string;
  action: string;
  severity: "INFO" | "SECURITY";
  actor: string | null;
  targetType: string | null;
  targetId: string | null;
  createdAt: string;
}
export interface AnalyticsDto {
  days: number;
  revenue: number;
  orders: number;
  averageOrder: number;
  newCustomers: number;
  daily: { date: string; revenue: number; orders: number }[];
  topProducts: { name: string; units: number; revenue: number }[];
  ordersByStatus: { status: OrderStatus; count: number }[];
  lowStock: { productId: string; name: string; sku: string; stock: number }[];
}
