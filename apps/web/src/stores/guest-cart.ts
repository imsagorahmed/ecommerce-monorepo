import { type CartLineInput, MAX_CART_LINES, MAX_QTY_PER_LINE, mergeCartSchema } from "@repo/shared";
import { create } from "zustand";
import { persist } from "zustand/middleware";

interface GuestCart {
  items: CartLineInput[];
  add: (item: CartLineInput) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  clear: () => void;
}
/** Ids and quantities only. Prices are never kept in the browser. */
export const useGuestCart = create<GuestCart>()(
  persist(
    (set) => ({
      items: [],
      add: ({ variantId, quantity }) =>
        set(({ items }) => {
          const had = items.find((i) => i.variantId === variantId);
          if (!had) return { items: [...items, { variantId, quantity }].slice(0, MAX_CART_LINES) };
          const next = Math.min(MAX_QTY_PER_LINE, had.quantity + quantity);
          return { items: items.map((i) => (i === had ? { variantId, quantity: next } : i)) };
        }),
      setQuantity: (variantId, quantity) =>
        set(({ items }) => ({
          items: quantity > 0 ? items.map((i) => (i.variantId === variantId ? { variantId, quantity } : i)) : items.filter((i) => i.variantId !== variantId),
        })),
      clear: () => set({ items: [] }),
    }),
    {
      name: "guest-cart",
      version: 1,
      partialize: ({ items }) => ({ items }),
      // localStorage can be edited by anyone; ignore anything that doesn't fit.
      merge: (saved, current) => {
        const ok = mergeCartSchema.safeParse(saved);
        return ok.success ? { ...current, items: ok.data.items } : current;
      },
    },
  ),
);
