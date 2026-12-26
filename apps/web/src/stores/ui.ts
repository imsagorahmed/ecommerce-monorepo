import { create } from "zustand";

export const useUi = create<{ cartOpen: boolean; coupon: string | null }>()(() => ({ cartOpen: false, coupon: null }));
export const setCartOpen = (cartOpen: boolean) => useUi.setState({ cartOpen });
export const setCoupon = (coupon: string | null) => useUi.setState({ coupon });
