import type { Metadata } from "next";
import { EditProduct } from "@/components/admin/products";

export const metadata: Metadata = { title: "Edit product" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <EditProduct id={encodeURIComponent((await params).id)} />;
}
