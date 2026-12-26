"use client";
import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Free hosting puts the API to sleep; the first visitor may land here while it wakes. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => startTransition(() => (router.refresh(), reset())), 8000);
    return () => clearTimeout(t);
  }, [router, reset]);
  return (
    <main className="wrap grid min-h-[70dvh] content-center justify-items-start">
      <h1 className="text-4xl sm:text-5xl">The shop didn&apos;t answer</h1>
      <p className="mt-4 max-w-prose text-lg">It may be starting up, which can take up to a minute after a quiet spell. This page will try again by itself.</p>
      <Button className="mt-6" onClick={() => startTransition(() => (router.refresh(), reset()))}>
        Try again now
      </Button>
    </main>
  );
}
