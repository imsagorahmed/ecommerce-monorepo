"use client";
import { type CartDto, type CartLineDto, FREE_SHIPPING_THRESHOLD, MAX_QTY_PER_LINE, couponCodeSchema, formatMoney } from "@repo/shared";
import { Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { useCart, useSetQuantity } from "@/lib/hooks";
import { options } from "@/lib/utils";
import { setCartOpen, setCoupon, useUi } from "@/stores/ui";
import { Price } from "./product-card";
import { Button } from "./ui/button";
import { Dialog, DialogContent } from "./ui/dialog";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

export function QuantityPicker({ value, max, onChange, disabled, label }: { value: number; max: number; onChange: (n: number) => void; disabled?: boolean; label: string }) {
  const btn = "grid size-10 place-items-center hover:bg-wash disabled:opacity-35 disabled:hover:bg-transparent";
  return (
    <div role="group" aria-label={label} className="inline-flex items-center rounded-[var(--radius)] border-2">
      <button type="button" className={btn} disabled={disabled || value <= 1} onClick={() => onChange(value - 1)} aria-label="One fewer">
        <Minus className="size-4" />
      </button>
      <output className="w-8 text-center font-medium">{value}</output>
      <button type="button" className={btn} disabled={disabled || value >= max} onClick={() => onChange(value + 1)} aria-label="One more">
        <Plus className="size-4" />
      </button>
    </div>
  );
}
export function CartLine({ line }: { line: CartLineDto }) {
  const set = useSetQuantity();
  const change = (quantity: number) => set.mutate({ variantId: line.variantId, quantity });
  const short = line.quantity > line.available;
  return (
    <li className="flex gap-4 border-b py-4">
      <Link href={`/products/${line.slug}`} className="w-20 shrink-0" tabIndex={-1} aria-hidden>
        {line.imageUrl && <img src={line.imageUrl} alt="" className="aspect-[4/5] w-full object-cover" />}
      </Link>
      <div className="min-w-0 grow">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/products/${line.slug}`} className="font-medium hover:underline">
            {line.name}
          </Link>
          <button type="button" className="-mt-1 -mr-2 grid size-9 shrink-0 place-items-center text-soft hover:text-red" onClick={() => change(0)} disabled={set.isPending} aria-label={`Remove ${line.name}`}>
            <X className="size-4.5" />
          </button>
        </div>
        <p className="text-soft">{options(line)}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <QuantityPicker label={`Quantity of ${line.name}`} value={line.quantity} max={Math.min(line.available, MAX_QTY_PER_LINE)} disabled={set.isPending} onChange={change} />
          <Price price={line.lineTotal} compareAt={line.compareAt ? line.compareAt * line.quantity : null} />
        </div>
        {short && (
          <p className="mt-2 text-red" role="alert">
            {line.available === 0 ? "This is sold out. Remove it to continue." : `Only ${line.available} left. `}
            {line.available > 0 && (
              <button type="button" className="underline" onClick={() => change(line.available)}>
                Change to {line.available}
              </button>
            )}
          </p>
        )}
      </div>
    </li>
  );
}
export function CouponForm({ cart }: { cart: CartDto }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  if (cart.coupon)
    return (
      <div className="flex items-center justify-between gap-3">
        <p className={cart.coupon.applied ? "text-green" : "text-red"} role="status">
          <span className="font-medium">{cart.coupon.code}</span> {cart.coupon.applied ? "applied" : `wasn't applied. ${cart.coupon.message}`}
        </p>
        <button type="button" className="link shrink-0" onClick={() => setCoupon(null)}>
          Remove
        </button>
      </div>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const r = couponCodeSchema.safeParse(code);
        setError(r.success ? undefined : "Enter the code as it was given to you.");
        if (r.success) setCoupon(r.data);
      }}
    >
      <div className="flex gap-2">
        <Input aria-label="Coupon code" placeholder="Coupon code" value={code} onChange={(e) => setCode(e.target.value)} className="uppercase placeholder:normal-case" />
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </div>
      {error && <p className="mt-1 text-sm text-red">{error}</p>}
    </form>
  );
}
export function Totals({ cart }: { cart: CartDto }) {
  const row = "flex justify-between gap-4";
  const away = FREE_SHIPPING_THRESHOLD - (cart.subtotal - cart.discount);
  return (
    <dl className="grid gap-1.5">
      <div className={row}>
        <dt>Items</dt>
        <dd>{formatMoney(cart.subtotal)}</dd>
      </div>
      {cart.discount > 0 && (
        <div className={`${row} text-green`}>
          <dt>Discount</dt>
          <dd>−{formatMoney(cart.discount)}</dd>
        </div>
      )}
      <div className={row}>
        <dt>Delivery</dt>
        <dd>{cart.shipping ? formatMoney(cart.shipping) : "Free"}</dd>
      </div>
      {cart.shipping > 0 && away > 0 && <p className="text-sm text-soft">Add {formatMoney(away)} more for free delivery.</p>}
      <div className={`${row} mt-1 border-t-2 border-ink pt-2 text-xl font-semibold`}>
        <dt>Total</dt>
        <dd>{formatMoney(cart.total)}</dd>
      </div>
    </dl>
  );
}
export function EmptyCart({ onLeave }: { onLeave?: () => void }) {
  return (
    <div className="py-10">
      <p className="text-lg">Your cart is empty.</p>
      <Button asChild className="mt-4">
        <Link href="/products" onClick={onLeave}>
          Browse products
        </Link>
      </Button>
    </div>
  );
}
export function CartSheet() {
  const open = useUi((s) => s.cartOpen);
  const { data: cart, error } = useCart();
  const close = () => setCartOpen(false);
  return (
    <Dialog open={open} onOpenChange={setCartOpen}>
      <DialogContent side="right" title="Your cart" className="flex flex-col py-0">
        {error && !cart ? (
          <p className="py-6 text-red">{errorMessage(error)}</p>
        ) : !cart ? (
          <Skeleton className="mt-5 h-28" />
        ) : cart.lines.length === 0 ? (
          <EmptyCart onLeave={close} />
        ) : (
          <>
            <ul className="grow">
              {cart.lines.map((l) => (
                <CartLine key={l.variantId} line={l} />
              ))}
            </ul>
            <div className="sticky bottom-0 grid gap-4 bg-white py-5">
              <Totals cart={cart} />
              <Button asChild size="lg">
                <Link href="/checkout" onClick={close}>
                  Check out
                </Link>
              </Button>
              <Link href="/cart" onClick={close} className="link justify-self-center">
                View cart and add a coupon
              </Link>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
