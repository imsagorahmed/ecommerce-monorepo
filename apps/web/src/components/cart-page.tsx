"use client";
import Link from "next/link";
import { errorMessage } from "@/lib/api";
import { useCart } from "@/lib/hooks";
import { CartLine, CouponForm, EmptyCart, Totals } from "./cart";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

export function CartPage() {
  const { data: cart, error } = useCart();
  if (!cart) return error ? <p className="mt-8 text-red">{errorMessage(error)}</p> : <Skeleton className="mt-8 h-64" />;
  if (cart.lines.length === 0) return <EmptyCart />;
  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[1fr_22rem] lg:gap-16">
      <ul className="border-t-2">
        {cart.lines.map((l) => (
          <CartLine key={l.variantId} line={l} />
        ))}
      </ul>
      <section aria-label="Summary" className="grid content-start gap-5 self-start bg-wash p-6 lg:sticky lg:top-28">
        <CouponForm cart={cart} />
        <Totals cart={cart} />
        {cart.hasStockIssue ? (
          <p className="text-red">Update the items marked in your cart to continue.</p>
        ) : (
          <Button asChild size="lg">
            <Link href="/checkout">Check out</Link>
          </Button>
        )}
      </section>
    </div>
  );
}
