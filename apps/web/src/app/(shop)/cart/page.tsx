import type { Metadata } from "next";
import { CartPage } from "@/components/cart-page";

export const metadata: Metadata = { title: "Your cart", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap pt-10">
      <h1 className="text-4xl sm:text-5xl">Your cart</h1>
      <CartPage />
    </div>
  );
}
