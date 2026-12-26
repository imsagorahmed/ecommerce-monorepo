import {
  type AddressDto,
  MAX_CART_LINES,
  MAX_QTY_PER_LINE,
  type SaveAddressInput,
  cartLineSchema,
  cartQuery,
  idParams,
  mergeCartSchema,
  productIdParams,
  quoteSchema,
  saveAddressSchema,
  setQuantitySchema,
  variantParams,
  wishlistSchema,
} from "@repo/shared";
import type { Address } from "../generated/prisma/client.js";
import { type Tx, db } from "../lib/db.js";
import { AppError, notFound } from "../lib/errors.js";
import { route } from "../lib/http.js";
import { cardsByIds } from "./catalog.js";
import { priceCart } from "./pricing.js";

const tag = "Cart";

export const cartItems = (userId: string, tx: Tx = db) =>
  tx.cartItem.findMany({
    where: { cart: { userId } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { variantId: true, quantity: true },
  });
const myCart = async (userId: string, couponCode?: string) => priceCart(await cartItems(userId), { userId, couponCode });

/** Locks the cart row so two tabs can't push it past its limits. */
async function lockCart(userId: string, tx: Tx) {
  const cart = await tx.cart.upsert({ where: { userId }, create: { userId }, update: { updatedAt: new Date() } });
  return cart.id;
}

route({
  method: "post",
  path: "/cart/quote",
  tag,
  summary: "Price a guest cart. Accepts ids and quantities only",
  access: "public",
  body: quoteSchema,
  returns: "CartDto",
  handler: ({ body }) => priceCart(body.items, { couponCode: body.couponCode }),
});

route({
  method: "get",
  path: "/cart",
  tag,
  summary: "Your saved cart, priced now",
  access: "user",
  query: cartQuery,
  returns: "CartDto",
  handler: ({ user, query }) => myCart(user.id, query.coupon),
});

route({
  method: "post",
  path: "/cart/items",
  tag,
  summary: "Add to cart. Adds to the quantity already there",
  access: "user",
  body: cartLineSchema,
  returns: "CartDto",
  handler: async ({ user, body }) => {
    await db.$transaction(async (tx) => {
      const cartId = await lockCart(user.id, tx);
      const variant = await tx.variant.findFirst({ where: { id: body.variantId, product: { isActive: true } } });
      if (!variant) throw notFound("Product");
      const existing = await tx.cartItem.findUnique({
        where: { cartId_variantId: { cartId, variantId: body.variantId } },
      });
      if (!existing && (await tx.cartItem.count({ where: { cartId } })) >= MAX_CART_LINES)
        throw new AppError(409, "CONFLICT", `A cart can hold ${MAX_CART_LINES} different items.`);
      const max = Math.min(variant.stock, MAX_QTY_PER_LINE);
      const had = existing?.quantity ?? 0;
      if (had + body.quantity > max)
        throw new AppError(
          409,
          "OUT_OF_STOCK",
          max === 0 ? "This item is out of stock." : `You can have up to ${max} of this item${had ? `, and ${had} ${had === 1 ? "is" : "are"} already in your cart` : ""}.`,
        );
      await tx.cartItem.upsert({
        where: { cartId_variantId: { cartId, variantId: body.variantId } },
        create: { cartId, ...body },
        update: { quantity: had + body.quantity },
      });
    });
    return myCart(user.id);
  },
});

route({
  method: "put",
  path: "/cart/items/:variantId",
  tag,
  summary: "Set a quantity. 0 removes the item",
  access: "user",
  params: variantParams,
  body: setQuantitySchema,
  query: cartQuery,
  returns: "CartDto",
  handler: async ({ user, params, body, query }) => {
    const where = { variantId: params.variantId, cart: { userId: user.id } };
    if (body.quantity === 0) await db.cartItem.deleteMany({ where });
    else {
      const { count } = await db.cartItem.updateMany({ where, data: { quantity: body.quantity } });
      if (!count) throw notFound("Cart item");
    }
    return myCart(user.id, query.coupon);
  },
});

route({
  method: "post",
  path: "/cart/merge",
  tag,
  summary: "Merge a guest cart after sign-in. Keeps the larger quantity, so repeating it is harmless",
  access: "user",
  body: mergeCartSchema,
  returns: "CartDto",
  handler: async ({ user, body }) => {
    await db.$transaction(async (tx) => {
      const cartId = await lockCart(user.id, tx);
      const known = await tx.variant.findMany({
        where: { id: { in: body.items.map((i) => i.variantId) }, product: { isActive: true } },
        select: { id: true },
      });
      const valid = new Set(known.map((v) => v.id));
      const current = new Map(
        (await tx.cartItem.findMany({ where: { cartId } })).map((i) => [i.variantId, i.quantity] as const),
      );
      for (const { variantId, quantity } of body.items) {
        if (!valid.has(variantId)) continue;
        const had = current.get(variantId);
        if (had === undefined && current.size >= MAX_CART_LINES) continue;
        const next = Math.max(had ?? 0, quantity);
        current.set(variantId, next);
        await tx.cartItem.upsert({
          where: { cartId_variantId: { cartId, variantId } },
          create: { cartId, variantId, quantity: next },
          update: { quantity: next },
        });
      }
    });
    return myCart(user.id);
  },
});

// ---------- wishlist ----------
route({
  method: "get",
  path: "/wishlist",
  tag: "Wishlist",
  summary: "Saved products",
  access: "user",
  returns: "ProductCardDto[]",
  handler: async ({ user }) => {
    const rows = await db.wishlistItem.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 });
    return cardsByIds(rows.map((r) => r.productId));
  },
});
route({
  method: "post",
  path: "/wishlist",
  tag: "Wishlist",
  summary: "Save a product",
  access: "user",
  body: wishlistSchema,
  handler: async ({ user, body }) => {
    if (!(await db.product.findFirst({ where: { id: body.productId, isActive: true } }))) throw notFound("Product");
    const key = { userId: user.id, productId: body.productId };
    await db.wishlistItem.upsert({ where: { userId_productId: key }, create: key, update: {} });
  },
});
route({
  method: "delete",
  path: "/wishlist/:productId",
  tag: "Wishlist",
  summary: "Remove a saved product",
  access: "user",
  params: productIdParams,
  handler: async ({ user, params }) => {
    await db.wishlistItem.deleteMany({ where: { userId: user.id, productId: params.productId } });
  },
});

// ---------- addresses ----------
const toAddress = ({ id, fullName, phone, line1, line2, city, postcode, isDefault }: Address): AddressDto => ({
  id,
  fullName,
  phone,
  line1,
  line2,
  city,
  postcode,
  isDefault,
});
const MAX_ADDRESSES = 10;

async function saveAddress(userId: string, input: SaveAddressInput, id?: string) {
  return db.$transaction(async (tx) => {
    // Serializes this person's address changes so there is always exactly one default.
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
    const mine = await tx.address.findMany({ where: { userId } });
    const current = mine.find((a) => a.id === id);
    if (id && !current) throw notFound("Address");
    if (!id && mine.length >= MAX_ADDRESSES)
      throw new AppError(409, "CONFLICT", `You can save up to ${MAX_ADDRESSES} addresses.`);
    const others = mine.filter((a) => a.id !== id);
    const isDefault = input.isDefault === true || current?.isDefault === true || others.length === 0;
    if (isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    const data = { ...input, line2: input.line2 || null, isDefault, userId };
    return toAddress(id ? await tx.address.update({ where: { id }, data }) : await tx.address.create({ data }));
  });
}

route({
  method: "get",
  path: "/addresses",
  tag: "Account",
  summary: "Your delivery addresses",
  access: "user",
  returns: "AddressDto[]",
  handler: async ({ user }) =>
    (await db.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] })).map(toAddress),
});
route({
  method: "post",
  path: "/addresses",
  tag: "Account",
  summary: "Add an address",
  access: "user",
  body: saveAddressSchema,
  status: 201,
  returns: "AddressDto",
  handler: ({ user, body }) => saveAddress(user.id, body),
});
route({
  method: "put",
  path: "/addresses/:id",
  tag: "Account",
  summary: "Edit an address",
  access: "user",
  params: idParams,
  body: saveAddressSchema,
  returns: "AddressDto",
  handler: ({ user, body, params }) => saveAddress(user.id, body, params.id),
});
route({
  method: "delete",
  path: "/addresses/:id",
  tag: "Account",
  summary: "Delete an address",
  access: "user",
  params: idParams,
  handler: async ({ user, params }) => {
    await db.$transaction(async (tx) => {
      const { count } = await tx.address.deleteMany({ where: { id: params.id, userId: user.id } });
      if (!count) throw notFound("Address");
      if (!(await tx.address.findFirst({ where: { userId: user.id, isDefault: true } }))) {
        const next = await tx.address.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "asc" } });
        if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
      }
    });
  },
});
