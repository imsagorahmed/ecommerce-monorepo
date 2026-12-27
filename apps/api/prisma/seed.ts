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
  White: "#FFFFFF", Black: "#17181A", Grey: "#8C9194", "Grey and black": "#8C9194", Navy: "#1D2540", "Navy check": "#262B47", "Royal blue": "#24409A",
  "Sky blue": "#9DC3EC", "Light blue": "#A9C1DE", "Mid blue": "#466C9B", Teal: "#2F9DB0", Lilac: "#C9C6EA", Lavender: "#D5C3DC", Mint: "#B4DCCB",
  "Bottle green": "#17392F", Olive: "#56543A", Khaki: "#8F8159", Camel: "#BE8A56", Stone: "#CFCFCD", Maroon: "#6E1C46", "Yellow check": "#D9A83C", "Washed black": "#2F3337",
};
/** Free stock photos from Unsplash. Replace them with photos of the real products before selling. */
const photo = (id: string, zoom = "") => `https://images.unsplash.com/photo-${id}?w=900&h=1200&fit=crop&q=75&auto=format${zoom}`;
const CLOSE_UP = "&crop=focalpoint&fp-x=0.5&fp-y=0.5&fp-z=1.9";
const LETTER = ["S", "M", "L", "XL", "XXL"];
const WAIST = ["30", "32", "34", "36"];

const categories = [
  { slug: "shirts", name: "Shirts", description: "Formal, casual and half sleeve.", art: "1620012253295-c15cc3e65df4" },
  { slug: "t-shirts", name: "T-shirts", description: "Plain cotton for every day.", art: "1618517351616-38fb9c5210c6" },
  { slug: "polos", name: "Polos", description: "Pique, stretch and knitted.", art: "1761956255479-484d7d4fe68a" },
  { slug: "pants", name: "Pants", description: "Chinos and jeans.", art: "1473966968600-fa801b869a1a" },
  { slug: "panjabi", name: "Panjabi", description: "For Fridays, Eid and weddings.", art: "1734418038517-ffc3a6a6751f" },
  { slug: "winter", name: "Winter", description: "Hoodies, jackets and blazers.", art: "1617171594207-430a01a9da3f" },
];
interface Sample {
  name: string; cat: string; taka: number; colors: { name: string; photos: string[] }[]; sizes?: string[]; sale?: number; featured?: boolean; sold: number; about: string;
}
const products: Sample[] = [
  { name: "Yellow check flannel shirt", cat: "shirts", taka: 1650, colors: [{ name: "Yellow check", photos: ["1607345366928-199ea26cfe3e"] }], featured: true, sold: 71, about: "Brushed cotton in a yellow and black check, with two buttoned chest pockets. Wear it buttoned, or open over a plain T-shirt.\n\nRegular fit. 100% cotton. Wash cold and hang to dry." },
  { name: "Long-sleeve Oxford shirt", cat: "shirts", taka: 1450, colors: [{ name: "Sky blue", photos: ["1620012253295-c15cc3e65df4"] }, { name: "Lilac", photos: ["1588359348347-9bc6cbbb689e"] }, { name: "Teal", photos: ["1589310243389-96a5483213a8"] }], featured: true, sold: 96, about: "A smooth cotton shirt with a firm collar that holds its shape under a tie and still looks right without one.\n\nSlim fit. Cotton with a little stretch. Medium iron." },
  { name: "Formal cutaway shirt", cat: "shirts", taka: 1550, colors: [{ name: "White", photos: ["1598033129183-c4f50c736f10"] }], sold: 58, about: "A crisp white shirt with a wide collar made for a full tie knot. Long tails, so it stays tucked in all day.\n\nSlim fit. Easy-iron cotton blend." },
  { name: "Half-sleeve camp shirt", cat: "shirts", taka: 1250, colors: [{ name: "White", photos: ["1593757147298-e064ed1419e5"] }], sale: 20, sold: 44, about: "An open collar, two chest pockets and light fabric that lets air through on humid days.\n\nRelaxed fit. Cotton and viscose. Wash cold." },
  { name: "Everyday crew T-shirt", cat: "t-shirts", taka: 590, colors: [{ name: "White", photos: ["1521572163474-6864f9cf17ab", "1586790170083-2f9ceadc732d"] }, { name: "Black", photos: ["1618517351616-38fb9c5210c6", "1571455786673-9d9d6c194f90"] }, { name: "Grey", photos: ["1622445275576-721325763afe"] }], featured: true, sold: 140, about: "The plain T-shirt you reach for first. Combed cotton with a neckband that doesn't go loose after a few washes.\n\nRegular fit. 180 gsm. 100% cotton." },
  { name: "Raglan sleeve T-shirt", cat: "t-shirts", taka: 690, colors: [{ name: "Grey and black", photos: ["1492447166138-50c3889fccb1"] }], sale: 15, sold: 37, about: "A soft grey body with darker half sleeves cut in one piece up to the collar, so nothing pulls at the shoulder.\n\nRegular fit. 100% cotton." },
  { name: "Classic pique polo", cat: "polos", taka: 1150, colors: [{ name: "Navy", photos: ["1788500304857-256ab412295c"] }, { name: "Grey", photos: ["1609655106619-9d28f4f79c49"] }, { name: "White", photos: ["1669791777450-d1ab3816c26d"] }], featured: true, sold: 88, about: "Textured pique cotton that keeps its shape and hides creases. Two buttons and ribbed cuffs.\n\nRegular fit. 220 gsm. Wash with similar colors." },
  { name: "Slim stretch polo", cat: "polos", taka: 1090, colors: [{ name: "Lavender", photos: ["1775816364124-b305f2b06ce7"] }, { name: "Light blue", photos: ["1775306413232-fecd45367613"] }], sold: 52, about: "A clean, close-fitting polo in smooth jersey with a little stretch.\n\nSlim fit. Cotton with 5% elastane." },
  { name: "Knitted polo", cat: "polos", taka: 1350, colors: [{ name: "Camel", photos: ["1761956255479-484d7d4fe68a", "1761956261160-5219e7d7fd52"] }], featured: true, sold: 33, about: "A fine knit with an open collar and ribbed hem. Dressier than a T-shirt and just as easy to wear.\n\nRegular fit. Cotton knit. Dry flat." },
  { name: "Slim chino pant", cat: "pants", taka: 1690, colors: [{ name: "Khaki", photos: ["1473966968600-fa801b869a1a"] }, { name: "Black", photos: ["1584865288642-42078afe6942"] }], sizes: WAIST, featured: true, sold: 79, about: "Cotton twill with a tapered leg. Smart enough for the office, soft enough for a long bus ride.\n\nSlim fit. Cotton with 2% elastane." },
  { name: "Slim stretch jeans", cat: "pants", taka: 1890, colors: [{ name: "Mid blue", photos: ["1555689502-c4b22d76c56f"] }, { name: "Light blue", photos: ["1582552938357-32b906df40cb"] }], sizes: WAIST, sale: 25, sold: 91, about: "Washed denim that moves with you, narrow from the knee down.\n\nSlim fit. 11 oz stretch denim. Wash inside out." },
  { name: "Straight-leg jeans", cat: "pants", taka: 1790, colors: [{ name: "Washed black", photos: ["1624378439575-d8705ad7ae80"] }], sizes: WAIST, sold: 41, about: "A straight leg and a mid rise in sturdy faded black denim.\n\nRegular fit. 12.5 oz cotton denim. The color fades a little with time." },
  { name: "Embroidered festive panjabi", cat: "panjabi", taka: 2850, colors: [{ name: "Mint", photos: ["1727835523545-70ee992b5763"] }], featured: true, sold: 48, about: "Small embroidered motifs over soft mint cotton silk, with a band collar and side slits. Made for Eid mornings and holud evenings.\n\nRegular fit. Dry clean, or hand wash cold. Pajama not included." },
  { name: "Everyday cotton panjabi", cat: "panjabi", taka: 1950, colors: [{ name: "White", photos: ["1734418038517-ffc3a6a6751f", "1734418053756-aad1c16d3558"] }, { name: "Maroon", photos: ["1628250521470-28c1fc54616c"] }, { name: "Black", photos: ["1744551358303-46edae8b374b"] }], featured: true, sold: 104, about: "A plain panjabi in breathable cotton for Fridays, family visits and long summer days.\n\nRegular fit. 100% cotton. Pajama not included." },
  { name: "Two-piece kabli set", cat: "panjabi", taka: 3250, colors: [{ name: "Royal blue", photos: ["1770359993283-a2c2f386584e"] }], sale: 10, sold: 29, about: "A shirt-collar kabli with buttoned cuffs and matching trousers, in one solid blue.\n\nRegular fit. Cotton blend. Medium iron." },
  { name: "Heavyweight pullover hoodie", cat: "winter", taka: 1790, colors: [{ name: "Stone", photos: ["1688111421205-a0a85415b224"] }, { name: "Bottle green", photos: ["1580079906050-84bb132e4c4f"] }, { name: "Mint", photos: ["1617171594207-430a01a9da3f"] }], featured: true, sold: 112, about: "Thick brushed fleece with a deep hood and a front pocket. Warm enough on its own for a Dhaka January.\n\nRelaxed fit. 340 gsm cotton blend." },
  { name: "Biker jacket", cat: "winter", taka: 5900, colors: [{ name: "Black", photos: ["1520975954732-35dd22299614", "1521223890158-f9f7c3d5d504"] }], sold: 24, about: "A short, fitted jacket with wide lapels and a slanted zip.\n\nSlim fit. Lined. Wipe clean with a soft cloth." },
  { name: "Hooded field jacket", cat: "winter", taka: 3450, colors: [{ name: "Olive", photos: ["1548883354-94bcfe321cbb"] }], sold: 36, about: "A longer jacket with four pockets, a stowed hood and a covered zip that keeps the wind out.\n\nRegular fit. Showerproof cotton blend." },
  { name: "Denim trucker jacket", cat: "winter", taka: 2690, colors: [{ name: "Light blue", photos: ["1516257984-b1b4d707412e"] }], sold: 47, about: "Washed denim with chest pockets and metal buttons. Light enough for November, easy to layer in January.\n\nRegular fit. 100% cotton." },
  { name: "Slim two-button blazer", cat: "winter", taka: 5450, colors: [{ name: "Black", photos: ["1617127365659-c47fa864d8bc", "1618886614638-80e3c103d31a"] }, { name: "Royal blue", photos: ["1617137984095-74e4e5e3613f"] }, { name: "Camel", photos: ["1552374196-1ab2a1c593e8"] }], featured: true, sold: 63, about: "A sharp jacket with a soft shoulder, for receptions, interviews and evenings out.\n\nSlim fit. Fully lined. Dry clean only." },
  { name: "Checked wool-blend blazer", cat: "winter", taka: 5950, colors: [{ name: "Navy check", photos: ["1592878904946-b3cd8ae243d0"] }], sold: 27, about: "A fine window check on deep navy, cut close through the waist.\n\nSlim fit. Wool blend. Dry clean only." },
  { name: "Long winter overcoat", cat: "winter", taka: 6900, colors: [{ name: "Grey", photos: ["1787436025288-874f0696fcca"] }], featured: true, sold: 18, about: "A knee-length coat that goes over a suit or a sweater. For trips north, and for the coldest week in Dhaka.\n\nRegular fit. Wool blend. Dry clean only." },
];
/** The first sample catalog, from when the shop sold homeware. Removed the first time this runs. */
const RETIRED = [
  "gamcha-check-shirt", "khadi-t-shirt", "handloom-check-scarf", "jute-market-tote", "canvas-roll-backpack", "block-print-zip-pouch", "clay-water-jug", "tong-tea-glasses-set-of-6",
  "enamel-tiffin-carrier", "flower-enamel-plates-set-of-2", "hurricane-lantern", "woven-cane-pendant", "folding-desk-lamp", "nakshi-stitched-cushion", "cane-mora-stool", "reed-floor-mat",
];
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function seedCatalog() {
  const retired = await db.product.findMany({ where: { slug: { in: RETIRED } }, select: { id: true } });
  if (retired.length) {
    // Orders keep their own copy of names, prices and pictures, so past orders still read correctly.
    await db.product.deleteMany({ where: { id: { in: retired.map((p) => p.id) } } });
    await db.category.deleteMany({ where: { slug: { in: ["wear", "carry", "table", "light", "home"] }, products: { none: {} } } });
    console.log(`Removed ${retired.length} products of the old sample catalog.`);
  } else {
    // Runs on every deploy, so never bring samples back once someone has worked on the catalog.
    if (await db.auditLog.findFirst({ where: { action: { startsWith: "product." } } })) return;
    if (await db.product.count()) return console.log("Products already exist, leaving the catalog alone.");
  }
  const ids = new Map<string, string>();
  for (const [i, { art, ...c }] of categories.entries()) {
    const row = await db.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: { ...c, imageUrl: photo(art), isFeatured: true, sortOrder: i },
    });
    ids.set(c.slug, row.id);
  }
  const now = Date.now();
  for (const [i, p] of products.entries()) {
    const variants = p.colors.flatMap(({ name: color }, ci) =>
      (p.sizes ?? LETTER).map((size, si) => ({
        sku: `TR-${101 + i}-${slugify(color).slice(0, 12)}-${size}`.toUpperCase(),
        color, size, colorHex: HEX[color] ?? null,
        priceAdjustment: size === "XXL" ? 100_00 : 0,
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
          create: p.colors.flatMap(({ name: color, photos: [first, second] }, ci) => [
            { url: photo(first!), alt: `${p.name} in ${color.toLowerCase()}`, color, sortOrder: ci * 2 },
            { url: second ? photo(second) : photo(first!, CLOSE_UP), alt: `${second ? "Another view" : "Close-up"} of the ${color.toLowerCase()} ${p.name.toLowerCase()}`, color, sortOrder: ci * 2 + 1 },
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
