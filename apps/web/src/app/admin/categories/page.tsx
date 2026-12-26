import type { Metadata } from "next";
import { Suspense } from "react";
import { Categories } from "@/components/admin/catalog";

export const metadata: Metadata = { title: "Categories" };
export default function Page() {
  return (
    <Suspense>
      <Categories />
    </Suspense>
  );
}
