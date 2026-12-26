import type { CategoryDto, ProductCardDto } from "@repo/shared";
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { serverApi, serverPage, siteUrl } from "@/lib/server-api";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = siteUrl();
  const categories = await serverApi<CategoryDto[]>("/categories");
  const products: ProductCardDto[] = [];
  for (let page = 1, last = 1; page <= last && page <= 100; page++) {
    const r = await serverPage<ProductCardDto>(`/products?sort=newest&pageSize=60&page=${page}`);
    products.push(...(r?.data ?? []));
    last = r?.meta.totalPages ?? 0;
  }
  return [
    { url: base },
    { url: `${base}/products` },
    ...categories.map((c) => ({ url: `${base}/products?category=${c.slug}` })),
    ...products.map((p) => ({ url: `${base}/products/${p.slug}` })),
  ];
}
