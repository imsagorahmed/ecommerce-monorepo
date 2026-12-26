"use client";
import { type CategoryDto, PRODUCT_SORTS, type ProductSort } from "@repo/shared";
import { SlidersHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { useDebounced } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTrigger } from "./ui/dialog";
import { Check } from "./ui/field";
import { Input, Select } from "./ui/input";

/** Filters live in the address bar, so results can be shared and the back button works. */
function useFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const [pending, start] = useTransition();
  const set = (changes: Record<string, string | null>) => {
    const q = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) if (v) q.set(k, v); else q.delete(k);
    q.delete("page");
    start(() => router.push(`/products${q.size ? `?${q}` : ""}`, { scroll: false }));
  };
  return { params, set, pending };
}

export function Filters({ categories }: { categories: CategoryDto[] }) {
  const { params, set, pending } = useFilters();
  const active = params.get("category");
  const legend = "mb-2 font-display text-xl font-bold";
  const pick = "block w-full py-1.5 text-left hover:underline hover:underline-offset-4";
  return (
    <div className={cn("grid gap-8 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <fieldset>
        <legend className={legend}>Category</legend>
        {[{ slug: null, name: "Everything", productCount: null }, ...categories].map((c) => (
          <button key={c.name} type="button" className={cn(pick, active === c.slug && "font-semibold text-indigo")} aria-pressed={active === c.slug} onClick={() => set({ category: c.slug })}>
            {c.name} {c.productCount !== null && <span className="font-normal text-soft">({c.productCount})</span>}
          </button>
        ))}
      </fieldset>
      <PriceRange key={`${params.get("minPrice")}-${params.get("maxPrice")}`} legend={legend} />
      <fieldset>
        <legend className={legend}>Rating</legend>
        {[["4", "4 stars and up"], ["3", "3 stars and up"], ["", "Any rating"]].map(([v, label]) => (
          <label key={v} className="flex cursor-pointer items-center gap-2.5 py-1">
            <input type="radio" name="rating" className="size-[1.1rem] accent-indigo" checked={(params.get("minRating") ?? "") === v} onChange={() => set({ minRating: v || null })} />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className={legend}>Show only</legend>
        <Check label="In stock" checked={params.get("inStock") === "true"} onChange={(e) => set({ inStock: e.target.checked ? "true" : null })} />
        <Check label="On sale" checked={params.get("onSale") === "true"} onChange={(e) => set({ onSale: e.target.checked ? "true" : null })} />
      </fieldset>
    </div>
  );
}

function PriceRange({ legend }: { legend: string }) {
  const { params, set } = useFilters();
  const taka = (k: string) => (params.get(k) ? String(Number(params.get(k)) / 100) : "");
  const [min, setMin] = useState(taka("minPrice"));
  const [max, setMax] = useState(taka("maxPrice"));
  const settled = useDebounced(`${min}|${max}`, 700);
  useEffect(() => {
    const [a, b] = settled.split("|").map((v) => (/^\d{1,6}$/.test(v) ? String(Number(v) * 100) : null));
    if (settled === `${min}|${max}` && ((a ?? null) !== params.get("minPrice") || (b ?? null) !== params.get("maxPrice"))) set({ minPrice: a ?? null, maxPrice: b ?? null });
    // Runs when typing pauses, not when other filters change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled]);
  const clean = (v: string) => v.replace(/\D/g, "").slice(0, 6);
  return (
    <fieldset>
      <legend className={legend}>Price in taka</legend>
      <div className="flex items-center gap-2">
        <Input inputMode="numeric" aria-label="Lowest price in taka" placeholder="From" value={min} onChange={(e) => setMin(clean(e.target.value))} />
        <Input inputMode="numeric" aria-label="Highest price in taka" placeholder="To" value={max} onChange={(e) => setMax(clean(e.target.value))} />
      </div>
    </fieldset>
  );
}

const sortNames: Record<ProductSort, string> = { relevance: "Best match", newest: "Newest", price_asc: "Price, low to high", price_desc: "Price, high to low", rating: "Highest rated", popular: "Most popular" };
export function SortSelect() {
  const { params, set } = useFilters();
  return (
    <Select aria-label="Sort by" className="w-auto" value={params.get("sort") ?? "relevance"} onChange={(e) => set({ sort: e.target.value === "relevance" ? null : e.target.value })}>
      {PRODUCT_SORTS.map((s) => (
        <option key={s} value={s}>
          {sortNames[s]}
        </option>
      ))}
    </Select>
  );
}
export function FilterSheet({ categories }: { categories: CategoryDto[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" className="lg:hidden">
          <SlidersHorizontal /> Filter
        </Button>
      </DialogTrigger>
      <DialogContent side="left" title="Filter">
        <Filters categories={categories} />
      </DialogContent>
    </Dialog>
  );
}
