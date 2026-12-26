"use client";
import { type ProductCardDto, formatMoney } from "@repo/shared";
import { Heart, Star } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useToggleWishlist, useWishlist } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";

export function Price({ price, compareAt, className }: { price: number; compareAt: number | null; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-x-2 font-medium", className)}>
      <span className={compareAt ? "text-red" : undefined}>{formatMoney(price)}</span>
      {compareAt && (
        <s className="text-[0.85em] font-normal text-soft">
          <span className="sr-only">was </span>
          {formatMoney(compareAt)}
        </s>
      )}
    </span>
  );
}
export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex", className)} role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("size-[1.1em]", n <= Math.round(value) ? "fill-yellow text-[#b88a0b]" : "text-line")} />
      ))}
    </span>
  );
}
export function WishButton({ productId, name, className }: { productId: string; name: string; className?: string }) {
  const { data } = useWishlist();
  const toggle = useToggleWishlist();
  const status = useSession((s) => s.status);
  const router = useRouter();
  const path = usePathname();
  const saved = data?.some((p) => p.id === productId) ?? false;
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      disabled={toggle.isPending}
      onClick={() => (status === "user" ? toggle.mutate({ productId, saved }) : router.push(`/login?next=${encodeURIComponent(path)}`))}
      className={cn("grid size-11 place-items-center rounded-full bg-white hover:text-red", className)}
    >
      <Heart className={cn("size-5", saved && "fill-red text-red")} />
    </button>
  );
}
export function ProductCard({ product: p, priority, className, imageClass }: { product: ProductCardDto; priority?: boolean; className?: string; imageClass?: string }) {
  const off = p.compareAt ? Math.round((1 - p.price / p.compareAt) * 100) : 0;
  return (
    <article className={cn("group relative flex flex-col", className)}>
      <div className={cn("relative aspect-[4/5] overflow-hidden bg-wash", imageClass)}>
        {p.image && <img src={p.image.url} alt={p.image.alt} width={800} height={1000} loading={priority ? "eager" : "lazy"} className={cn("size-full object-cover", !p.inStock && "opacity-50")} />}
        {off > 0 && <span className="absolute top-3 left-3 bg-red px-2 py-0.5 font-medium text-white">{off}% off</span>}
        {!p.inStock && <span className="absolute bottom-3 left-3 bg-white px-2 py-0.5 font-medium">Sold out</span>}
      </div>
      <div className="mt-3 flex flex-col justify-between gap-x-3 sm:flex-row sm:items-start">
        <h3 className="font-sans text-lg leading-snug font-medium tracking-normal [font-stretch:100%]">
          <Link href={`/products/${p.slug}`} className="after:absolute after:inset-0 group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">
            {p.name}
          </Link>
        </h3>
        <Price price={p.price} compareAt={p.compareAt} className="shrink-0 text-lg leading-snug sm:justify-end" />
      </div>
      <div className="mt-1 flex items-center gap-3 text-soft">
        {p.ratingCount > 0 && (
          <span className="inline-flex items-center gap-1">
            <Star className="size-4 fill-yellow text-[#b88a0b]" aria-hidden />
            <span className="sr-only">Rated</span> {p.ratingAvg.toFixed(1)} ({p.ratingCount})
          </span>
        )}
        {p.colors.length > 1 && (
          <span className="inline-flex gap-1.5" role="img" aria-label={`Colors: ${p.colors.map((c) => c.name).join(", ")}`}>
            {p.colors.map((c) => (
              <span key={c.name} className="size-3.5 rounded-full border border-ink/25" style={{ background: c.hex ?? "#fff" }} />
            ))}
          </span>
        )}
      </div>
      <WishButton productId={p.id} name={p.name} className="absolute top-2 right-2 z-10" />
    </article>
  );
}
