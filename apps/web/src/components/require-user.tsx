"use client";
import type { UserDto } from "@repo/shared";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/stores/session";
import { Skeleton } from "./ui/skeleton";

/** Sends guests to sign in and back. This is for convenience; the API enforces access on every request. */
export function RequireUser({ children }: { children: (user: UserDto) => React.ReactNode }) {
  const { status, user } = useSession();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (status === "guest") router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [status, router, path]);
  if (status !== "user" || !user) return <Skeleton className="h-64" />;
  return children(user);
}
