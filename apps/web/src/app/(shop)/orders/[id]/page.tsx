import type { Metadata } from "next";
import { Suspense } from "react";
import { Order } from "@/components/orders";

export const metadata: Metadata = { title: "Your order", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="wrap pt-10">
      <Suspense>
        <Order id={encodeURIComponent(id)} />
      </Suspense>
    </div>
  );
}
