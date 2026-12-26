import type { Metadata } from "next";
import { Checkout } from "@/components/checkout";

export const metadata: Metadata = { title: "Check out", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap pt-10">
      <h1 className="text-4xl sm:text-5xl">Check out</h1>
      <div className="mt-8">
        <Checkout />
      </div>
    </div>
  );
}
