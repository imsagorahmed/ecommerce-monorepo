import type { HomeDto } from "@repo/shared";
import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { serverApi } from "@/lib/server-api";
import { formatDateTime } from "@/lib/utils";

const cutouts = [
  ["hurricane-lantern", "h-[62%]"],
  ["jute-tote", "h-[84%]"],
  ["clay-jug", "h-[70%]"],
  ["cane-stool", "h-[76%] max-sm:hidden"],
];

export default async function Home() {
  const { categories, featured, trending, flashSale } = await serverApi<HomeDto>("/home");
  const saleEnds = flashSale.map((p) => p.saleEndsAt).filter((d) => d !== null).sort()[0];
  const heading = "text-3xl sm:text-4xl";
  return (
    <>
      <section className="gamcha relative overflow-hidden">
        <div className="wrap grid items-end gap-6 pt-10 sm:pt-16 lg:grid-cols-[minmax(0,30rem)_1fr] lg:gap-4">
          <div className="self-center bg-white p-7 sm:p-10 lg:mb-16">
            <h1 className="text-[2.6rem] sm:text-6xl">Everyday things, made in Bangladesh</h1>
            <p className="mt-5 text-xl text-ink/85">Handloom, jute, clay and cane from makers across the country. Order today and pay in cash at your door.</p>
            <Button asChild size="lg" className="mt-7">
              <Link href="/products">Shop everything</Link>
            </Button>
          </div>
          <div className="flex h-56 items-end justify-center sm:h-80 lg:h-[30rem]" aria-hidden>
            {cutouts.map(([name, size]) => (
              <img key={name} src={`/products/cutout-${name}.svg`} alt="" className={`-mx-3 w-auto min-w-0 sm:-mx-2 lg:-mx-5 ${size}`} />
            ))}
          </div>
        </div>
      </section>

      <section className="wrap mt-16" aria-labelledby="categories">
        <h2 id="categories" className="sr-only">
          Shop by category
        </h2>
        <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0">
          {categories.map((c) => (
            <li key={c.id} className="w-40 shrink-0 snap-start sm:w-auto">
              <Link href={`/products?category=${c.slug}`} className="group block">
                {c.imageUrl && <img src={c.imageUrl} alt="" className="aspect-square w-full object-cover" />}
                <span className="mt-3 block font-display text-2xl font-bold group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">{c.name}</span>
                <span className="mt-1 block leading-snug text-soft">{c.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {flashSale.length > 0 && saleEnds && (
        <section className="mt-20 bg-yellow" aria-labelledby="sale">
          <div className="wrap py-12">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 id="sale" className={heading}>
                  Flash sale
                </h2>
                <p className="mt-2 text-lg">Ends {formatDateTime(saleEnds)}, or when stock runs out.</p>
              </div>
              <Countdown until={saleEnds} />
            </div>
            <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4 [&_.text-soft]:text-ink/80 [&_.text-red]:text-[#8f0f1b]">
              {flashSale.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section className="wrap mt-20" aria-labelledby="featured">
          <h2 id="featured" className={heading}>
            New and worth a look
          </h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
            {featured.slice(0, 5).map((p, i) => (
              <ProductCard key={p.id} product={p} {...(i === 0 && { className: "col-span-2 lg:row-span-2", imageClass: "lg:aspect-auto lg:grow" })} />
            ))}
          </div>
        </section>
      )}

      <section className="wrap mt-20" aria-labelledby="trending">
        <div className="flex items-end justify-between gap-4">
          <h2 id="trending" className={heading}>
            What people are buying
          </h2>
          <Link href="/products?sort=popular" className="link shrink-0 text-lg">
            See all
          </Link>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
          {trending.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>
    </>
  );
}
