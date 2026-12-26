import type { Metadata } from "next";
import { Orders } from "@/components/orders";

export const metadata: Metadata = { title: "Your orders", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap max-w-[60rem] pt-10">
      <h1 className="mb-8 text-4xl sm:text-5xl">Your orders</h1>
      <Orders />
    </div>
  );
}
