import type { PageMeta } from "@repo/shared";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function Pager({ meta, basePath, query }: { meta: PageMeta; basePath: string; query: string }) {
  if (meta.totalPages <= 1) return null;
  const href = (page: number) => {
    const q = new URLSearchParams(query);
    if (page > 1) q.set("page", String(page));
    else q.delete("page");
    return `${basePath}${q.size ? `?${q}` : ""}`;
  };
  const near = Array.from({ length: meta.totalPages }, (_, i) => i + 1).filter((p) => p === 1 || p === meta.totalPages || Math.abs(p - meta.page) <= 1);
  const box = "grid h-11 min-w-11 place-items-center rounded-[var(--radius)] px-3 font-medium";
  return (
    <nav aria-label="Pages" className="mt-14 flex flex-wrap items-center justify-center gap-1">
      {meta.page > 1 && (
        <Link className={cn(box, "hover:bg-wash")} href={href(meta.page - 1)} rel="prev">
          Previous
        </Link>
      )}
      {near.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - near[i - 1]! > 1 && <span aria-hidden>…</span>}
          <Link href={href(p)} aria-label={`Page ${p}`} aria-current={p === meta.page ? "page" : undefined} className={cn(box, p === meta.page ? "bg-indigo text-white" : "hover:bg-wash")}>
            {p}
          </Link>
        </span>
      ))}
      {meta.page < meta.totalPages && (
        <Link className={cn(box, "hover:bg-wash")} href={href(meta.page + 1)} rel="next">
          Next
        </Link>
      )}
    </nav>
  );
}
