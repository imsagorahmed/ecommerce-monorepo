import {
  type CategoryDto,
  type HomeDto,
  LOW_STOCK_THRESHOLD,
  type ProductCardDto,
  type ProductDetailDto,
  type ProductListQuery,
  type ReviewDto,
  type ReviewEligibilityDto,
  productListQuery,
  reviewListQuery,
  reviewSchema,
  slugParams,
} from "@repo/shared";
import { type Tx, Prisma, db, isUniqueViolation } from "../lib/db.js";
import { conflict, forbidden, notFound } from "../lib/errors.js";
import { type Paged, paged, route } from "../lib/http.js";
import { cached, clearCatalogCache } from "../lib/redis.js";
import { priceOf } from "./pricing.js";

const tag = "Catalog";

const cardInclude = {
  category: true,
  images: { orderBy: { sortOrder: "asc" } },
  variants: { orderBy: { sortOrder: "asc" } },
} satisfies Prisma.ProductInclude;
type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

function toCard(p: CardRow): ProductCardDto {
  const colors = new Map<string, string | null>();
  for (const v of p.variants) if (v.color) colors.set(v.color, v.colorHex);
  const image = p.images[0];
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    category: { name: p.category.name, slug: p.category.slug },
    image: image ? { url: image.url, alt: image.alt } : null,
    colors: [...colors].map(([name, hex]) => ({ name, hex })),
    ratingAvg: p.ratingAvg,
    ratingCount: p.ratingCount,
    inStock: p.variants.some((v) => v.stock > 0),
    ...priceOf(p),
  };
}
/** Loads cards in the order the ids were given. */
export async function cardsByIds(ids: string[]) {
  const rows = await db.product.findMany({ where: { id: { in: ids }, isActive: true }, include: cardInclude });
  const byId = new Map(rows.map((r) => [r.id, toCard(r)]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

// Same rule as applyPercentOff() in @repo/shared, so filters agree with displayed prices.
const saleLive = Prisma.sql`(p."salePercent" IS NOT NULL AND p."saleStartsAt" <= now() AND now() < p."saleEndsAt")`;
const livePrice = Prisma.sql`(CASE WHEN ${saleLive} THEN p."price" - floor(p."price"::numeric * p."salePercent" / 100)::int ELSE p."price" END)`;
const document = Prisma.sql`(setweight(to_tsvector('english', p."name"), 'A') || setweight(to_tsvector('english', p."description"), 'B'))`;

/** Exact words first. Only when nothing matches, names spelled roughly like the search. */
async function listProducts(q: ProductListQuery, fuzzy = false): Promise<Paged<ProductCardDto>> {
  const where: Prisma.Sql[] = [Prisma.sql`p."isActive"`];
  let rank = Prisma.sql`p."isFeatured"::int`;
  // Letters and digits only, so user input can never be read as search operators.
  const words = q.q?.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, 8) ?? [];
  if (q.q && words.length === 0) return paged<ProductCardDto>([], 0, q);
  if (words.length) {
    const phrase = words.join(" ");
    const tsquery = Prisma.sql`to_tsquery('english', ${words.map((w) => `${w}:*`).join(" & ")})`;
    where.push(fuzzy ? Prisma.sql`word_similarity(${phrase}, p."name") >= 0.4` : Prisma.sql`${document} @@ ${tsquery}`);
    rank = fuzzy ? Prisma.sql`word_similarity(${phrase}, p."name")` : Prisma.sql`ts_rank(${document}, ${tsquery})`;
  }
  if (q.category) where.push(Prisma.sql`c."slug" = ${q.category}`);
  if (q.minPrice !== undefined) where.push(Prisma.sql`${livePrice} >= ${q.minPrice}`);
  if (q.maxPrice !== undefined) where.push(Prisma.sql`${livePrice} <= ${q.maxPrice}`);
  if (q.minRating !== undefined) where.push(Prisma.sql`p."ratingAvg" >= ${q.minRating}`);
  if (q.onSale === "true") where.push(saleLive);
  if (q.inStock === "true")
    where.push(Prisma.sql`EXISTS (SELECT 1 FROM "Variant" v WHERE v."productId" = p."id" AND v."stock" > 0)`);

  const order = {
    relevance: Prisma.sql`${rank} DESC, p."soldCount" DESC`,
    newest: Prisma.sql`p."createdAt" DESC`,
    price_asc: Prisma.sql`${livePrice} ASC`,
    price_desc: Prisma.sql`${livePrice} DESC`,
    rating: Prisma.sql`p."ratingAvg" DESC, p."ratingCount" DESC`,
    popular: Prisma.sql`p."soldCount" DESC`,
  }[q.sort];

  const from = Prisma.sql`FROM "Product" p JOIN "Category" c ON c."id" = p."categoryId" WHERE ${Prisma.join(where, " AND ")}`;
  const [ids, count] = await Promise.all([
    db.$queryRaw<{ id: string }[]>`SELECT p."id" ${from} ORDER BY ${order}, p."id" LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n ${from}`,
  ]);
  const total = count[0]?.n ?? 0;
  if (total === 0 && words.length && !fuzzy) return listProducts(q, true);
  return paged(await cardsByIds(ids.map((r) => r.id)), total, q);
}

export async function listCategories(): Promise<CategoryDto[]> {
  const rows = await db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: { where: { isActive: true } } } } },
  });
  return rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products }));
}

route({
  method: "get",
  path: "/home",
  tag,
  summary: "Everything the homepage shows",
  access: "public",
  returns: "HomeDto",
  handler: () =>
    cached("home", async (): Promise<HomeDto> => {
      const now = new Date();
      const pick = (args: Prisma.ProductFindManyArgs) =>
        db.product.findMany({ ...args, where: { isActive: true, ...args.where }, include: cardInclude }) as Promise<CardRow[]>;
      const [categories, featured, trending, flashSale] = await Promise.all([
        listCategories(),
        pick({ where: { isFeatured: true }, orderBy: { createdAt: "desc" }, take: 6 }),
        pick({ orderBy: [{ soldCount: "desc" }, { ratingCount: "desc" }], take: 8 }),
        pick({
          where: { salePercent: { not: null }, saleStartsAt: { lte: now }, saleEndsAt: { gt: now } },
          orderBy: { saleEndsAt: "asc" },
          take: 4,
        }),
      ]);
      return {
        categories: categories.filter((c) => c.isFeatured),
        featured: featured.map(toCard),
        trending: trending.map(toCard),
        flashSale: flashSale.map(toCard),
      };
    }),
});

route({
  method: "get",
  path: "/categories",
  tag,
  summary: "All categories",
  access: "public",
  returns: "CategoryDto[]",
  handler: () => cached("categories", listCategories),
});

route({
  method: "get",
  path: "/products",
  tag,
  summary: "Search, filter, sort and page through products",
  access: "public",
  query: productListQuery,
  returns: "ApiPage<ProductCardDto>",
  handler: async ({ query }) => {
    // Free-form searches and price ranges have endless combinations, so only the common views are cached.
    if (query.q || query.minPrice !== undefined || query.maxPrice !== undefined || query.page > 20) return listProducts(query);
    const { data, meta } = await cached(`list:${JSON.stringify(query)}`, () => listProducts(query));
    return paged(data, meta.total, query);
  },
});

route({
  method: "get",
  path: "/products/:slug",
  tag,
  summary: "Product page details",
  access: "public",
  params: slugParams,
  returns: "ProductDetailDto",
  handler: ({ params }) =>
    cached(`product:${params.slug}`, async (): Promise<ProductDetailDto> => {
      const p = await db.product.findFirst({ where: { slug: params.slug, isActive: true }, include: cardInclude });
      if (!p) throw notFound("Product");
      const related = await db.product.findMany({
        where: { categoryId: p.categoryId, isActive: true, id: { not: p.id } },
        orderBy: { soldCount: "desc" },
        take: 4,
        include: cardInclude,
      });
      return {
        ...toCard(p),
        description: p.description,
        images: p.images.map(({ url, alt, color }) => ({ url, alt, color })),
        variants: p.variants.map((v) => {
          const { price, compareAt } = priceOf(p, v.priceAdjustment);
          return {
            id: v.id,
            sku: v.sku,
            size: v.size,
            color: v.color,
            colorHex: v.colorHex,
            price,
            compareAt,
            available: Math.min(v.stock, LOW_STOCK_THRESHOLD + 1),
          };
        }),
        related: related.map(toCard),
      };
    }),
});

// ---------- reviews ----------
/** Shows "Nadia R." rather than a full name. */
export const publicName = (name: string) => {
  const [first = "Customer", ...rest] = name.split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0]!.toUpperCase()}.` : first;
};
export async function refreshRating(productId: string, tx: Tx) {
  const r = await tx.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: true });
  await tx.product.update({
    where: { id: productId },
    data: { ratingAvg: Math.round((r._avg.rating ?? 0) * 10) / 10, ratingCount: r._count },
  });
}
async function activeProductId(slug: string) {
  const p = await db.product.findFirst({ where: { slug, isActive: true }, select: { id: true } });
  if (!p) throw notFound("Product");
  return p.id;
}
async function eligibility(productId: string, userId: string): Promise<ReviewEligibilityDto> {
  const [review, bought] = await Promise.all([
    db.review.findUnique({ where: { productId_userId: { productId, userId } } }),
    db.orderItem.findFirst({ where: { productId, order: { userId, status: "DELIVERED" } } }),
  ]);
  if (review) return { canReview: false, reason: "ALREADY_REVIEWED" };
  return bought ? { canReview: true, reason: "OK" } : { canReview: false, reason: "NOT_PURCHASED" };
}

route({
  method: "get",
  path: "/products/:slug/reviews",
  tag: "Reviews",
  summary: "Reviews of a product, newest first",
  access: "public",
  params: slugParams,
  query: reviewListQuery,
  returns: "ApiPage<ReviewDto>",
  handler: async ({ params, query }) => {
    const productId = await activeProductId(params.slug);
    const [rows, total] = await Promise.all([
      db.review.findMany({
        where: { productId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: { user: { select: { name: true } } },
      }),
      db.review.count({ where: { productId } }),
    ]);
    const data: ReviewDto[] = rows.map((r) => ({
      id: r.id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      author: publicName(r.user.name),
      createdAt: r.createdAt.toISOString(),
    }));
    return paged(data, total, query);
  },
});

route({
  method: "get",
  path: "/products/:slug/reviews/eligibility",
  tag: "Reviews",
  summary: "Whether you can review this product",
  access: "user",
  params: slugParams,
  returns: "ReviewEligibilityDto",
  handler: async ({ params, user }) => eligibility(await activeProductId(params.slug), user.id),
});

route({
  method: "post",
  path: "/products/:slug/reviews",
  tag: "Reviews",
  summary: "Review a product you've received. One review per product",
  access: "user",
  limit: "write",
  params: slugParams,
  body: reviewSchema,
  status: 201,
  handler: async ({ params, body, user }) => {
    const productId = await activeProductId(params.slug);
    const e = await eligibility(productId, user.id);
    if (e.reason === "ALREADY_REVIEWED") throw conflict("You've already reviewed this product.");
    if (!e.canReview) throw forbidden("You can review a product once an order with it has been delivered.");
    try {
      await db.$transaction(async (tx) => {
        const { id } = await tx.review.create({ data: { ...body, productId, userId: user.id } });
        await refreshRating(productId, tx);
        return id;
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict("You've already reviewed this product.");
      throw err;
    }
    await clearCatalogCache();
    return { message: "Review published." };
  },
});
