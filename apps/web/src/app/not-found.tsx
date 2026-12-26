import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="wrap grid min-h-[70dvh] content-center justify-items-start">
      <h1 className="text-4xl sm:text-5xl">This page isn&apos;t here</h1>
      <p className="mt-4 text-lg">It may have moved, or the product may no longer be sold.</p>
      <Button asChild className="mt-6">
        <Link href="/products">Browse products</Link>
      </Button>
    </main>
  );
}
