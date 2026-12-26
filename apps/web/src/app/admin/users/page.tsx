import type { Metadata } from "next";
import { Suspense } from "react";
import { People } from "@/components/admin/people";

export const metadata: Metadata = { title: "People" };
export default function Page() {
  return (
    <Suspense>
      <People />
    </Suspense>
  );
}
