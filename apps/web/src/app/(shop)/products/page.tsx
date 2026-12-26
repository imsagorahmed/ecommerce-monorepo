import type { CategoryDto, ProductCardDto } from "@repo/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { FilterSheet, Filters, SortSelect } from "@/components/filters";
import { Pager } from "@/components/pager";
import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { serverApi, serverPage } from "@/lib/server-api";

type Search = Record<string, string | string[] | undefined>;
const KEYS = ["q", "category", "minPrice", "maxPrice", "minRating", "inStock", "onSale", "sort", "page"];
const toQuery = (s: Search) => new URLSearchParams(KEYS.flatMap((k) => (typeof s[k] === "string" && s[k] ? [[k, s[k]]] : [])));

const titleFor = (q: URLSearchParams, categories: CategoryDto[]) =>
  q.get("q") ? `Results for “${q.get("q")}”` : (categories.find((c) => c.slug === q.get("category"))?.name ?? (q.get("onSale") === "true" ? "On sale" : "Everything"));

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const q = toQuery(await searchParams);
  const categories = await serverApi<CategoryDto[]>("/categories").catch(() => []);
  const category = categories.find((c) => c.slug === q.get("category"));
  // Search engines index categories, not every combination of filters.
  const plain = [...q.keys()].every((k) => k === "category" || k === "page");
  return {
    title: titleFor(q, categories),
    ...(category?.description && { description: category.description }),
    alternates: { canonical: category ? `/products?category=${category.slug}` : "/products" },
    ...(!plain && { robots: { index: false, follow: true } }),
  };
}

export default async function Products({ searchParams }: { searchParams: Promise<Search> }) {
  const q = toQuery(await searchParams);
  const [categories, result] = await Promise.all([serverApi<CategoryDto[]>("/categories"), serverPage<ProductCardDto>(`/products?${q}`)]);
  const category = categories.find((c) => c.slug === q.get("category"));
  const total = result?.meta.total ?? 0;
  return (
    <div className="wrap pt-10">
      <h1 className="text-4xl break-words sm:text-5xl">{titleFor(q, categories)}</h1>
      {category && !q.get("q") && <p className="mt-3 text-lg text-soft">{category.description}</p>}
      <div className="mt-8 grid gap-10 lg:grid-cols-[14rem_1fr]">
        <aside aria-label="Filters" className="hidden lg:block">
          <Filters categories={categories} />
        </aside>
        <div>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p role="status">
              {total} {total === 1 ? "product" : "products"}
            </p>
            <div className="flex gap-2">
              <FilterSheet categories={categories} />
              <SortSelect />
            </div>
          </div>
          {result && result.data.length > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3">
                {result.data.map((p, i) => (
                  <ProductCard key={p.id} product={p} priority={i < 3} />
                ))}
              </div>
              <Pager meta={result.meta} basePath="/products" query={q.toString()} />
            </>
          ) : (
            <div className="border-t-2 py-12">
              <p className="text-xl">Nothing matches these filters.</p>
              <p className="mt-1 text-soft">Try a wider price range or fewer filters.</p>
              <Button asChild variant="outline" className="mt-5">
                <Link href="/products">Show everything</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
