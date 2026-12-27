import { FREE_SHIPPING_THRESHOLD, type HomeDto, type ProductCardDto, SHIPPING_FEE, formatMoney } from "@repo/shared";
import Link from "next/link";
import { Countdown } from "@/components/countdown";
import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { photo } from "@/lib/photos";
import { serverApi, serverPage } from "@/lib/server-api";
import { formatDateTime } from "@/lib/utils";

const hero = [
  { id: "1593757147298-e064ed1419e5", alt: "Man in a white half-sleeve shirt" },
  { id: "1727835523545-70ee992b5763", alt: "Man in a mint green panjabi" },
  { id: "1617127365659-c47fa864d8bc", alt: "Man in a black blazer" },
];

export default async function Home() {
  const [{ categories, featured, trending, flashSale }, winter] = await Promise.all([
    serverApi<HomeDto>("/home"),
    serverPage<ProductCardDto>("/products?category=winter&pageSize=4").catch(() => null),
  ]);
  const saleEnds = flashSale.map((p) => p.saleEndsAt).filter((d) => d !== null).sort()[0];
  const heading = "text-3xl sm:text-4xl";
  const row = "mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:grid-cols-4";
  return (
    <>
      <section className="relative">
        <div className="grid h-[72svh] max-h-[46rem] min-h-[30rem] grid-cols-1 gap-1 overflow-hidden sm:grid-cols-3">
          {hero.map((p, i) => (
            <img key={p.id} src={photo(p.id, 900, 1200)} alt={p.alt} width={900} height={1200} fetchPriority="high" className={`size-full object-cover object-[50%_25%] ${i ? "max-sm:hidden" : ""}`} />
          ))}
        </div>
        <div className="wrap">
          <div className="sewn relative -mt-32 max-w-2xl bg-white px-9 py-9 [--stitch-inset:0.8rem] sm:-mt-40 sm:px-14 sm:py-11">
            <h1 className="text-[2.35rem] sm:text-[3.4rem]">Shirts, panjabis and winter jackets for men</h1>
            <p className="mt-4 text-lg text-soft">Order today and pay in cash when it reaches your door, anywhere in Bangladesh.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/products">Shop all clothes</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/products?category=winter">Winter collection</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap mt-16" aria-labelledby="categories">
        <h2 id="categories" className={heading}>
          Shop by category
        </h2>
        <ul className="-mx-4 mt-8 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">
          {categories.map((c) => (
            <li key={c.id} className="w-40 shrink-0 snap-start sm:w-auto">
              <Link href={`/products?category=${c.slug}`} className="group block">
                {c.imageUrl && <img src={c.imageUrl} alt="" width={600} height={800} loading="lazy" className="aspect-[3/4] w-full bg-wash object-cover" />}
                <span className="mt-3 block text-lg font-semibold group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">{c.name}</span>
                <span className="mt-0.5 block text-sm leading-snug text-soft">{c.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {featured.length > 0 && (
        <section className="wrap mt-24" aria-labelledby="featured">
          <div className="flex items-end justify-between gap-4">
            <h2 id="featured" className={heading}>
              New arrivals
            </h2>
            <Link href="/products?sort=newest" className="link shrink-0">
              See all
            </Link>
          </div>
          <div className={row}>
            {featured.slice(0, 4).map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {winter && winter.data.length > 0 && (
        <section className="mt-24 bg-brand text-white" aria-labelledby="winter">
          <div className="grid lg:grid-cols-[5fr_7fr]">
            <img src={photo("1688111421205-a0a85415b224", 1100, 1200)} alt="Man in a stone grey hoodie" width={1100} height={1200} loading="lazy" className="aspect-[4/3] size-full object-cover object-[50%_30%] lg:aspect-auto" />
            <div className="px-4 py-12 sm:px-8 lg:px-12 lg:py-16">
              <h2 id="winter" className={heading}>
                For the cold months
              </h2>
              <p className="mt-3 max-w-md text-lg text-white/85">Hoodies for the morning bus, blazers and coats for wedding season.</p>
              <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 xl:grid-cols-4 [&_.text-red]:text-white [&_.text-soft]:text-white/75 [&_button_.text-red]:text-red [&_button]:text-ink [&_[role=img]>span]:border-white/60">
                {winter.data.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
              <Button asChild size="lg" className="mt-10 bg-white text-ink hover:bg-wash">
                <Link href="/products?category=winter">See all winter clothes</Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {flashSale.length > 0 && saleEnds && (
        <section className="wrap mt-24" aria-labelledby="sale">
          <div className="flex flex-wrap items-end justify-between gap-6 border-t-2 border-red pt-6">
            <div>
              <h2 id="sale" className={`${heading} text-red`}>
                Flash sale
              </h2>
              <p className="mt-2 text-lg">Ends {formatDateTime(saleEnds)}, or when stock runs out.</p>
            </div>
            <Countdown until={saleEnds} />
          </div>
          <div className={row}>
            {flashSale.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      <section className="wrap mt-24" aria-labelledby="trending">
        <div className="flex items-end justify-between gap-4">
          <h2 id="trending" className={heading}>
            Popular right now
          </h2>
          <Link href="/products?sort=popular" className="link shrink-0">
            See all
          </Link>
        </div>
        <div className={row}>
          {trending.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      <section className="wrap mt-24" aria-label="How ordering works">
        <ul className="grid gap-8 border-y py-10 sm:grid-cols-3">
          {[
            ["Cash on delivery", "Pay when the parcel is in your hands."],
            [`${formatMoney(SHIPPING_FEE)} delivery`, `Anywhere in Bangladesh. Free on orders from ${formatMoney(FREE_SHIPPING_THRESHOLD)}.`],
            ["Change your mind", "Cancel free of charge any time before it ships."],
          ].map(([title, text]) => (
            <li key={title}>
              <p className="text-lg font-semibold">{title}</p>
              <p className="mt-1 text-soft">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
