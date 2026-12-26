/**
 * Fills an empty shop: the first super admin, and a sample catalog to replace with your own.
 * Outside production it also adds demo shoppers with orders and clearly labelled sample reviews.
 * Safe to run again: it never overwrites what is already there.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { FREE_SHIPPING_THRESHOLD, SHIPPING_FEE, emailSchema, passwordSchema } from "@repo/shared";
import { hashPassword } from "../src/lib/crypto.js";
import { assertUtc, db } from "../src/lib/db.js";
import { clearCatalogCache, redis } from "../src/lib/redis.js";

const DAY = 86_400_000;
const isProd = process.env.NODE_ENV === "production";

async function seedAdmin() {
  if (await db.user.findFirst({ where: { role: "SUPER_ADMIN" } })) return;
  const email = emailSchema.parse(process.env.SEED_ADMIN_EMAIL || "admin@example.com");
  const given = process.env.SEED_ADMIN_PASSWORD;
  const password = given ? passwordSchema.parse(given) : `Aa1${randomBytes(12).toString("base64url")}`;
  await db.user.create({
    data: { email, name: "Store Owner", role: "SUPER_ADMIN", emailVerifiedAt: new Date(), passwordHash: await hashPassword(password) },
  });
  console.log(`\nSuper admin created: ${email}${given ? "" : `\nPassword (shown once): ${password}`}\n`);
}

const HEX: Record<string, string> = {
  Indigo: "#2A3A8C", Red: "#D2293D", Green: "#1F7A52", White: "#F7F5EF", Black: "#24262E",
  Clay: "#B65A3A", Clear: "#BFD3EA", Natural: "#D9B98A", Yellow: "#F0B429",
};
const categories = [
  { slug: "wear", name: "Wear", description: "Handloom and khadi for every day.", art: "check-shirt-indigo" },
  { slug: "carry", name: "Carry", description: "Bags for the market, the bus and the office.", art: "jute-tote-red" },
  { slug: "table", name: "Table", description: "Clay, enamel and glass for meals and tea.", art: "enamel-plates-indigo" },
  { slug: "light", name: "Light", description: "Lamps for load-shedding and late reading.", art: "hurricane-lantern-red" },
  { slug: "home", name: "Home", description: "Cane, reed and stitched cotton.", art: "nakshi-cushion-red" },
];
interface Sample {
  art: string; name: string; cat: string; taka: number; colors: string[]; sizes?: string[]; sale?: number; featured?: boolean; sold: number; about: string;
}
const products: Sample[] = [
  { art: "check-shirt", name: "Gamcha check shirt", cat: "wear", taka: 1450, colors: ["Indigo", "Red", "Green"], sizes: ["S", "M", "L", "XL"], featured: true, sold: 64, about: "A short-sleeved shirt cut from handloom gamcha cloth. The weave is open, so it stays cool in humid weather, and it softens with every wash.\n\nRegular fit. 100% cotton. Wash cold with similar colors; the dye runs a little the first time." },
  { art: "khadi-tee", name: "Khadi t-shirt", cat: "wear", taka: 750, colors: ["Indigo", "White", "Black"], sizes: ["S", "M", "L", "XL"], sold: 88, about: "A plain tee in hand-spun khadi cotton with one small embroidered flower on the chest.\n\nMidweight and slightly textured. Pre-washed, so it keeps its size." },
  { art: "handloom-scarf", name: "Handloom check scarf", cat: "wear", taka: 890, colors: ["Red", "Green"], sale: 20, sold: 31, about: "A long woven scarf with a knotted fringe. Wide enough to use as a light shawl on winter mornings.\n\n70 × 200 cm. 100% cotton." },
  { art: "jute-tote", name: "Jute market tote", cat: "carry", taka: 650, colors: ["Indigo", "Red"], featured: true, sold: 120, about: "Natural jute with a printed flower band and long cotton handles. The flat base stands up on its own while you fill it.\n\n42 × 38 × 16 cm. Carries about 12 kg. Wipe clean; don't machine wash." },
  { art: "canvas-backpack", name: "Canvas roll backpack", cat: "carry", taka: 2350, colors: ["Green", "Indigo"], featured: true, sold: 42, about: "Heavy cotton canvas with two buckled straps, a front pocket and a padded sleeve that takes a 15-inch laptop.\n\n20 litres. Wax-coated against light rain." },
  { art: "zip-pouch", name: "Block-print zip pouch", cat: "carry", taka: 320, colors: ["Red", "Indigo"], sold: 75, about: "A small lined pouch printed by hand with a carved wooden block, so no two are quite the same.\n\n22 × 15 cm. Fits a phone, keys and a charger." },
  { art: "clay-jug", name: "Clay water jug", cat: "table", taka: 580, colors: ["Clay"], featured: true, sold: 53, about: "An unglazed terracotta jug that keeps drinking water cool without a fridge. Water seeps through the clay and cools it as it evaporates.\n\n2.5 litres. Soak it overnight before first use." },
  { art: "tea-glasses", name: "Tong tea glasses, set of 6", cat: "table", taka: 420, colors: ["Clear"], sold: 97, about: "The ribbed glasses you know from every roadside tea stall, in heavier glass that lasts longer at home.\n\n120 ml each. Dishwasher safe." },
  { art: "tiffin-carrier", name: "Enamel tiffin carrier", cat: "table", taka: 1290, colors: ["Red", "Green"], sale: 15, sold: 38, about: "Three stacking bowls that lock into one steel frame, with a painted flower on every tier. Keeps curry away from rice until lunch.\n\n3 × 600 ml. Enamel on steel. Hand wash." },
  { art: "enamel-plates", name: "Flower enamel plates, set of 2", cat: "table", taka: 780, colors: ["Indigo", "Red"], sold: 45, about: "Light, stackable plates with a painted border. Good for the table, better for a rooftop picnic.\n\n26 cm. Enamel on steel. Small chips are normal over the years and don't affect use." },
  { art: "hurricane-lantern", name: "Hurricane lantern", cat: "light", taka: 990, colors: ["Red", "Green"], sale: 25, featured: true, sold: 58, about: "The classic storm lantern, still the calmest light during load-shedding. The glass lifts with one lever and the wick adjusts from the side.\n\n30 cm tall. Burns kerosene, about 14 hours per fill. Never leave it burning unattended or use it in a closed room." },
  { art: "cane-pendant", name: "Woven cane pendant", cat: "light", taka: 3200, colors: ["Natural"], sold: 19, about: "A wide cane shade that throws a soft patterned light. Hang it low over a dining table.\n\n50 cm across, with 1.5 m of cable. Takes one E27 bulb, up to 12 W LED." },
  { art: "desk-lamp", name: "Folding desk lamp", cat: "light", taka: 1850, colors: ["Yellow", "Indigo"], sale: 30, sold: 47, about: "A two-joint arm and a head that turns, so the light lands on the page and not in your eyes.\n\nReaches 55 cm. Takes one E27 bulb, up to 9 W LED. Bulb included." },
  { art: "nakshi-cushion", name: "Nakshi stitched cushion", cat: "home", taka: 960, colors: ["Red", "Indigo"], featured: true, sold: 66, about: "A cotton cushion cover worked in running stitch, the way nakshi kantha quilts are made.\n\n45 × 45 cm. Hidden zip. Pad included." },
  { art: "cane-stool", name: "Cane mora stool", cat: "home", taka: 1650, colors: ["Red", "Green"], sold: 28, about: "The village mora with a bright painted rim. Light enough to carry to the balcony with one hand.\n\n42 cm tall. Holds up to 110 kg. Keep it out of standing rain." },
  { art: "woven-mat", name: "Reed floor mat", cat: "home", taka: 1180, colors: ["Green"], sold: 22, about: "A smooth reed mat with a diamond pattern, cool to sit or sleep on. Rolls up small when you need the floor back.\n\n120 × 180 cm. Wipe with a damp cloth and dry flat." },
];
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function seedCatalog() {
  // Runs on every deploy, so never bring samples back once someone has worked on the catalog.
  if (await db.auditLog.findFirst({ where: { action: { startsWith: "product." } } })) return;
  if (await db.product.count()) return console.log("Products already exist, leaving the catalog alone.");
  const ids = new Map<string, string>();
  for (const [i, { art, ...c }] of categories.entries()) {
    const row = await db.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: { ...c, imageUrl: `/products/${art}.svg`, isFeatured: true, sortOrder: i },
    });
    ids.set(c.slug, row.id);
  }
  const now = Date.now();
  for (const [i, p] of products.entries()) {
    const variants = p.colors.flatMap((color, ci) =>
      (p.sizes ?? [null]).map((size, si) => ({
        sku: [slugify(p.art).toUpperCase(), color.slice(0, 3).toUpperCase(), size].filter(Boolean).join("-"),
        color, size, colorHex: HEX[color] ?? null,
        priceAdjustment: size === "XL" ? 100_00 : 0,
        // A believable mix, including a few low and sold-out options.
        stock: (i * 7 + ci * 5 + si * 11) % 9 === 0 ? 0 : 3 + ((i * 13 + ci * 17 + si * 7) % 38),
        sortOrder: ci * 10 + si,
      })),
    );
    await db.product.create({
      data: {
        name: p.name, slug: slugify(p.name), description: p.about, categoryId: ids.get(p.cat)!, price: p.taka * 100,
        isFeatured: p.featured ?? false,
        soldCount: isProd ? 0 : p.sold,
        createdAt: new Date(now - (products.length - i) * DAY),
        ...(p.sale && { salePercent: p.sale, saleStartsAt: new Date(now - 60_000), saleEndsAt: new Date(now + 5 * DAY) }),
        images: {
          create: p.colors.flatMap((color, ci) => [
            { url: `/products/${p.art}-${color.toLowerCase()}.svg`, alt: `${p.name} in ${color.toLowerCase()}`, color, sortOrder: ci * 2 },
            { url: `/products/${p.art}-${color.toLowerCase()}-detail.svg`, alt: `Close-up of the ${color.toLowerCase()} ${p.name.toLowerCase()}`, color, sortOrder: ci * 2 + 1 },
          ]),
        },
        variants: { create: variants },
      },
    });
  }
  await db.coupon.createMany({
    skipDuplicates: true,
    data: [
      { code: "WELCOME10", type: "PERCENT", value: 10, minSubtotal: 500_00, maxDiscount: 500_00, startsAt: new Date(now - DAY), endsAt: new Date(now + 90 * DAY), perUserLimit: 1 },
      { code: "TAKA200", type: "FIXED", value: 200_00, minSubtotal: 2000_00, startsAt: new Date(now - DAY), endsAt: new Date(now + 30 * DAY), usageLimit: 100, perUserLimit: 1 },
    ],
  });
  console.log(`Added ${products.length} sample products, ${categories.length} categories and 2 coupons.`);
}

/** Never runs in production, so invented shoppers can't end up in a real shop. */
async function seedDemoActivity() {
  if (await db.order.count()) return;
  const passwordHash = await hashPassword("Demo-Shopper-1");
  const shoppers = await Promise.all(
    [["Demo Shopper", "shopper@example.com"], ["Sample Two", "sample2@example.com"], ["Sample Three", "sample3@example.com"]].map(([name, email], i) =>
      db.user.create({
        data: {
          name: name!, email: email!, passwordHash, emailVerifiedAt: new Date(), createdAt: new Date(Date.now() - (20 - i * 6) * DAY),
          addresses: { create: { fullName: name!, phone: "01712345678", line1: "House 12, Road 5, Dhanmondi", city: "Dhaka", postcode: "1209", isDefault: true } },
        },
        include: { addresses: true },
      }),
    ),
  );
  const variants = await db.variant.findMany({ include: { product: { include: { images: true } } }, orderBy: { sku: "asc" } });
  for (let i = 0; i < 26; i++) {
    const user = shoppers[i % 3]!;
    const address = user.addresses[0]!;
    const daysAgo = Math.floor((25 - i) * 1.1);
    const picks = [variants[(i * 7) % variants.length]!, variants[(i * 11 + 5) % variants.length]!].slice(0, 1 + (i % 2));
    const items = picks.map((v, k) => {
      const unitPrice = v.product.price + v.priceAdjustment;
      const quantity = 1 + ((i + k) % 3 === 0 ? 1 : 0);
      return {
        productId: v.productId, variantId: v.id, name: v.product.name, sku: v.sku, size: v.size, color: v.color,
        imageUrl: v.product.images.find((m) => m.color === v.color)?.url ?? null, quantity, unitPrice, lineTotal: unitPrice * quantity,
      };
    });
    const subtotal = items.reduce((n, x) => n + x.lineTotal, 0);
    const shipping = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
    const status = i === 9 ? "CANCELLED" : daysAgo > 5 ? "DELIVERED" : daysAgo > 3 ? "SHIPPED" : daysAgo > 1 ? "CONFIRMED" : "PENDING";
    const createdAt = new Date(Date.now() - daysAgo * DAY - (i % 8) * 3_600_000);
    const steps = status === "CANCELLED" ? (["PENDING", "CANCELLED"] as const) : (["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED"] as const).slice(0, ["PENDING", "CONFIRMED", "SHIPPED", "DELIVERED"].indexOf(status) + 1);
    await db.order.create({
      data: {
        number: `DEMO-${String(i + 1).padStart(4, "0")}`, userId: user.id, idempotencyKey: randomUUID(), status, createdAt,
        paymentMethod: "COD", paymentStatus: status === "DELIVERED" ? "PAID" : "UNPAID", subtotal, discount: 0, shipping, total: subtotal + shipping,
        shipName: address.fullName, shipPhone: address.phone, shipLine1: address.line1, shipCity: address.city, shipPostcode: address.postcode,
        items: { create: items },
        events: { create: steps.map((s, k) => ({ status: s, createdAt: new Date(createdAt.getTime() + k * 8 * 3_600_000) })) },
      },
    });
  }
  const all = await db.product.findMany();
  for (const [i, p] of all.entries())
    for (const [k, u] of shoppers.entries()) {
      if ((i + k) % 4 === 0) continue;
      await db.review.create({
        data: { productId: p.id, userId: u.id, rating: 5 - ((i * 3 + k * 2) % 3), title: "Sample review", body: "Placeholder text for the demo shop. Real reviews come from customers whose order was delivered." },
      });
    }
  await db.$executeRaw`
    UPDATE "Product" p SET "ratingAvg" = r.avg, "ratingCount" = r.n
    FROM (SELECT "productId", round(avg("rating"), 1)::float8 AS avg, count(*)::int AS n FROM "Review" GROUP BY 1) r
    WHERE r."productId" = p."id"`;
  console.log("Added demo shoppers, orders and sample reviews. Sign in as shopper@example.com / Demo-Shopper-1");
}

await assertUtc();
await seedAdmin();
await seedCatalog();
if (!isProd) await seedDemoActivity();
await clearCatalogCache();
await db.$disconnect();
await redis?.quit();
