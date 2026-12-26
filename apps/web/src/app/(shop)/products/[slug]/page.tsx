import { CURRENCY, type ProductDetailDto, STORE_NAME } from "@repo/shared";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { ProductCard } from "@/components/product-card";
import { ProductView } from "@/components/product-view";
import { Reviews } from "@/components/reviews";
import { serverApi, siteUrl } from "@/lib/server-api";

type Props = { params: Promise<{ slug: string }> };
const load = async (params: Props["params"]) => serverApi<ProductDetailDto>(`/products/${encodeURIComponent((await params).slug)}`);
const short = (s: string) => (s.split("\n")[0]!.length > 155 ? `${s.slice(0, 152)}…` : s.split("\n")[0]!);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load(params);
  return {
    title: p.name,
    description: short(p.description),
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: { title: p.name, description: short(p.description), images: p.images.slice(0, 1).map((i) => ({ url: i.url, alt: i.alt })) },
  };
}

export default async function ProductPage({ params }: Props) {
  const p = await load(params);
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const url = `${siteUrl()}/products/${p.slug}`;
  const prices = p.variants.map((v) => v.price / 100);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    description: p.description,
    image: p.images.map((i) => new URL(i.url, siteUrl()).href),
    sku: p.variants[0]?.sku,
    category: p.category.name,
    brand: { "@type": "Brand", name: STORE_NAME },
    offers: {
      "@type": "AggregateOffer",
      url,
      priceCurrency: CURRENCY,
      lowPrice: Math.min(...prices),
      highPrice: Math.max(...prices),
      offerCount: p.variants.length,
      availability: `https://schema.org/${p.inStock ? "InStock" : "OutOfStock"}`,
    },
    ...(p.ratingCount > 0 && { aggregateRating: { "@type": "AggregateRating", ratingValue: p.ratingAvg, reviewCount: p.ratingCount } }),
  };
  return (
    <div className="wrap pt-6">
      {/* "<" is escaped so product text can never close the script tag. */}
      <script type="application/ld+json" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-5 text-soft">
        <Link href="/products" className="link">
          Everything
        </Link>
        <span aria-hidden> / </span>
        <Link href={`/products?category=${p.category.slug}`} className="link">
          {p.category.name}
        </Link>
      </nav>
      <ProductView product={p} />
      <Reviews slug={p.slug} average={p.ratingAvg} count={p.ratingCount} />
      {p.related.length > 0 && (
        <section className="mt-20" aria-labelledby="related">
          <h2 id="related" className="text-3xl">
            More in {p.category.name}
          </h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {p.related.map((r) => (
              <ProductCard key={r.id} product={r} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
