import type { Metadata } from "next";
import { AdminOrder } from "@/components/admin/orders";

export const metadata: Metadata = { title: "Order" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <AdminOrder id={encodeURIComponent((await params).id)} />;
}
