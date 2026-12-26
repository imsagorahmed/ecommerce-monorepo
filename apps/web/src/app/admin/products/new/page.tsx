import type { Metadata } from "next";
import { Suspense } from "react";
import { EditProduct } from "@/components/admin/products";

export const metadata: Metadata = { title: "Add a product" };
export default function Page() {
  return (
    <Suspense>
      <EditProduct />
    </Suspense>
  );
}
