"use client";
import type { CartDto, ProductCardDto } from "@repo/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useGuestCart } from "@/stores/guest-cart";
import { useSession } from "@/stores/session";
import { useUi } from "@/stores/ui";
import { api, errorMessage } from "./api";

export function useDebounced<T>(value: T, ms = 250) {
  const [v, set] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => set(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** One cart for everyone: saved in the database when signed in, in the browser when not. */
export function useCart() {
  const status = useSession((s) => s.status);
  const items = useGuestCart((s) => s.items);
  const coupon = useUi((s) => s.coupon);
  const signedIn = status === "user";
  return useQuery({
    queryKey: signedIn ? ["cart", "user", coupon] : ["cart", "guest", coupon, items],
    queryFn: () =>
      signedIn
        ? api.get<CartDto>(`/cart${coupon ? `?coupon=${encodeURIComponent(coupon)}` : ""}`)
        : api.post<CartDto>("/cart/quote", { items, ...(coupon && { couponCode: coupon }) }),
    enabled: status !== "loading",
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}
export function useAddToCart() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: { variantId: string; quantity: number }) => {
      if (useSession.getState().status === "user") await api.post("/cart/items", item);
      else useGuestCart.getState().add(item);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["cart"] });
      useUi.setState({ cartOpen: true });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
export function useSetQuantity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ variantId, quantity }: { variantId: string; quantity: number }) => {
      if (useSession.getState().status === "user") await api.put(`/cart/items/${variantId}`, { quantity });
      else useGuestCart.getState().setQuantity(variantId, quantity);
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["cart"] }),
  });
}

export function useWishlist() {
  const signedIn = useSession((s) => s.status === "user");
  return useQuery({ queryKey: ["wishlist"], queryFn: () => api.get<ProductCardDto[]>("/wishlist"), enabled: signedIn, staleTime: 60_000 });
}
export function useToggleWishlist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, saved }: { productId: string; saved: boolean }) =>
      saved ? api.delete(`/wishlist/${productId}`) : api.post("/wishlist", { productId }),
    onSuccess: (_, { saved }) => {
      toast.success(saved ? "Removed from your wishlist" : "Saved to your wishlist");
      return qc.invalidateQueries({ queryKey: ["wishlist"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
