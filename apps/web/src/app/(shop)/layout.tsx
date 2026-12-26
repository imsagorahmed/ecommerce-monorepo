import { STORE_NAME } from "@repo/shared";
import type { CategoryDto } from "@repo/shared";
import Link from "next/link";
import { CartSheet } from "@/components/cart";
import { Header } from "@/components/header";
import { serverApi } from "@/lib/server-api";

export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const categories = await serverApi<CategoryDto[]>("/categories").catch(() => []);
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only z-50 bg-white p-3 focus:not-sr-only focus:absolute">
        Skip to content
      </a>
      <Header categories={categories} />
      <main id="main" className="grow">
        {children}
      </main>
      <footer className="mt-24 bg-ink text-white">
        <div className="wrap grid gap-10 py-14 sm:grid-cols-[2fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl font-bold">{STORE_NAME}</p>
            <p className="mt-2 max-w-sm text-white/80">Pay in cash when your order arrives. Delivery is ৳80 anywhere in Bangladesh, and free from ৳3,000.</p>
          </div>
          <nav aria-label="Shop" className="grid content-start gap-2">
            <h2 className="mb-1 text-lg">Shop</h2>
            {categories.map((c) => (
              <Link key={c.id} href={`/products?category=${c.slug}`} className="text-white/85 hover:text-white hover:underline">
                {c.name}
              </Link>
            ))}
          </nav>
          <nav aria-label="Your account" className="grid content-start gap-2">
            <h2 className="mb-1 text-lg">Your account</h2>
            {[["Orders", "/orders"], ["Wishlist", "/wishlist"], ["Details and security", "/account"]].map(([label, href]) => (
              <Link key={href} href={href!} className="text-white/85 hover:text-white hover:underline">
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
      <CartSheet />
    </div>
  );
}
