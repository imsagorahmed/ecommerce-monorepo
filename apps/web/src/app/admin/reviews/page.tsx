import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminReviews } from "@/components/admin/people";

export const metadata: Metadata = { title: "Reviews" };
export default function Page() {
  return (
    <Suspense>
      <AdminReviews />
    </Suspense>
  );
}
