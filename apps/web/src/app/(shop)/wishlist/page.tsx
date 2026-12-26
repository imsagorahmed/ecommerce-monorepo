import type { Metadata } from "next";
import { Wishlist } from "@/components/wishlist";

export const metadata: Metadata = { title: "Your wishlist", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap pt-10">
      <h1 className="mb-8 text-4xl sm:text-5xl">Your wishlist</h1>
      <Wishlist />
    </div>
  );
}
