import "server-only";
import type { ApiPage } from "@repo/shared";
import { notFound } from "next/navigation";
import { apiUrl } from "./api-url";

/** Reads public data while rendering a page. Kept for 30 seconds between visitors. */
export async function serverApi<T>(path: string): Promise<T> {
  const res = await fetch(`${apiUrl()}/api/v1${path}`, {
    headers: { "x-proxy-secret": process.env.PROXY_SECRET ?? "" },
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(25_000),
  });
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API answered ${res.status} for ${path}`);
  return ((await res.json()) as { data: T }).data;
}
export async function serverPage<T>(path: string): Promise<ApiPage<T> | null> {
  const res = await fetch(`${apiUrl()}/api/v1${path}`, {
    headers: { "x-proxy-secret": process.env.PROXY_SECRET ?? "" },
    next: { revalidate: 30 },
    signal: AbortSignal.timeout(25_000),
  });
  if (res.status === 400) return null; // filters edited by hand into something invalid
  if (!res.ok) throw new Error(`API answered ${res.status} for ${path}`);
  return (await res.json()) as ApiPage<T>;
}
export const siteUrl = () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
