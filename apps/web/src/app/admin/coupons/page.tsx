import type { Metadata } from "next";
import { Suspense } from "react";
import { Coupons } from "@/components/admin/catalog";

export const metadata: Metadata = { title: "Coupons" };
export default function Page() {
  return (
    <Suspense>
      <Coupons />
    </Suspense>
  );
}
