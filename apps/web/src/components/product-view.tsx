"use client";
import { LOW_STOCK_THRESHOLD, MAX_QTY_PER_LINE, type ProductDetailDto, type VariantDto } from "@repo/shared";
import { useState } from "react";
import { useAddToCart } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { QuantityPicker } from "./cart";
import { Price, Stars, WishButton } from "./product-card";
import { Button } from "./ui/button";

const unique = <T,>(xs: (T | null)[]) => [...new Set(xs.filter((x) => x !== null))];

export function ProductView({ product: p }: { product: ProductDetailDto }) {
  const first = p.variants.find((v) => v.available > 0) ?? p.variants[0]!;
  const [selected, setSelected] = useState<VariantDto>(first);
  const [quantity, setQuantity] = useState(1);
  const [shown, setShown] = useState(0);
  const add = useAddToCart();

  const colors = unique(p.variants.map((v) => v.color));
  const sizes = unique(p.variants.map((v) => v.size));
  const forColor = p.images.filter((i) => i.color === null || i.color === selected.color);
  const images = forColor.length ? forColor : p.images;
  const image = images[Math.min(shown, images.length - 1)]!;
  const find = (color: string | null, size: string | null) => p.variants.find((v) => v.color === color && v.size === size);

  function choose(color: string | null, size: string | null) {
    const v = find(color, size) ?? p.variants.find((x) => x.color === color && x.available > 0) ?? p.variants.find((x) => x.color === color);
    if (!v) return;
    if (v.color !== selected.color) setShown(0);
    setSelected(v);
    setQuantity(1);
  }
  const max = selected.available > LOW_STOCK_THRESHOLD ? MAX_QTY_PER_LINE : selected.available;
  const stock =
    selected.available === 0 ? "Sold out in this option" : selected.available <= LOW_STOCK_THRESHOLD ? `Only ${selected.available} left` : "In stock";
  return (
    <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-[7fr_5fr] lg:gap-14">
      <div className="flex flex-col-reverse gap-3 lg:flex-row">
        {images.length > 1 && (
          <div className="flex gap-3 lg:w-20 lg:flex-col" role="group" aria-label="Product pictures">
            {images.map((im, i) => (
              <button key={im.url} type="button" onClick={() => setShown(i)} aria-label={`Show picture ${i + 1}: ${im.alt}`} aria-pressed={im === image} className={cn("w-16 border-2 lg:w-20", im === image ? "border-ink" : "border-transparent hover:border-line")}>
                <img src={im.url} alt="" className="aspect-[4/5] w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <img src={image.url} alt={image.alt} width={800} height={1000} fetchPriority="high" className="aspect-[4/5] min-w-0 grow bg-wash object-cover" />
      </div>
      <div className="md:sticky md:top-28 md:self-start">
        <h1 className="text-4xl sm:text-5xl">{p.name}</h1>
        {p.ratingCount > 0 && (
          <a href="#reviews" className="link mt-3 inline-flex items-center gap-2">
            <Stars value={p.ratingAvg} /> {p.ratingAvg.toFixed(1)} from {p.ratingCount} {p.ratingCount === 1 ? "review" : "reviews"}
          </a>
        )}
        <p className="mt-4">
          <Price price={selected.price} compareAt={selected.compareAt} className="text-3xl" />
        </p>
        {colors.length > 0 && (
          <fieldset className="mt-7">
            <legend className="mb-2.5">
              Color: <span className="font-medium">{selected.color}</span>
            </legend>
            <div className="flex flex-wrap gap-3">
              {colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  aria-pressed={c === selected.color}
                  onClick={() => choose(c, selected.size)}
                  className={cn("size-10 rounded-full border border-ink/25 ring-offset-3", c === selected.color && "ring-2 ring-ink")}
                  style={{ background: p.variants.find((v) => v.color === c)?.colorHex ?? "#fff" }}
                />
              ))}
            </div>
          </fieldset>
        )}
        {sizes.length > 0 && (
          <fieldset className="mt-6">
            <legend className="mb-2.5">Size</legend>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => {
                const v = find(selected.color, s);
                const soldOut = !v || v.available === 0;
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={!v}
                    aria-pressed={s === selected.size}
                    aria-label={soldOut ? `${s}, sold out` : s}
                    onClick={() => choose(selected.color, s)}
                    className={cn("h-11 min-w-12 rounded-[var(--radius)] border-2 px-3.5 font-medium", s === selected.size ? "border-ink bg-ink text-white" : "hover:border-ink", soldOut && "line-through opacity-60")}
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        <p className={cn("mt-6 font-medium", selected.available === 0 ? "text-red" : selected.available <= LOW_STOCK_THRESHOLD ? "text-[#8a5a00]" : "text-green")} role="status">
          {stock}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {selected.available > 0 && <QuantityPicker label="Quantity" value={quantity} max={max} onChange={setQuantity} />}
          <Button size="lg" className="min-w-44 grow" disabled={selected.available === 0 || add.isPending} onClick={() => add.mutate({ variantId: selected.id, quantity })}>
            {selected.available === 0 ? "Sold out" : "Add to cart"}
          </Button>
          <WishButton productId={p.id} name={p.name} className="size-14 rounded-[var(--radius)] border-2" />
        </div>
        <div className="mt-8 grid max-w-prose gap-4 border-t-2 pt-6 text-lg">
          {p.description.split(/\n{2,}/).map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <p className="mt-6 text-soft">Pay in cash on delivery. Cancel free of charge any time before it ships.</p>
      </div>
    </div>
  );
}
