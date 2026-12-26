"use client";
import { type CheckoutInput, type OrderDetailDto, formatMoney } from "@repo/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ApiError, api, errorMessage } from "@/lib/api";
import { useCart } from "@/lib/hooks";
import { options } from "@/lib/utils";
import { setCoupon } from "@/stores/ui";
import { AddressForm, AddressLines, useAddresses } from "./address";
import { CouponForm, EmptyCart, Totals } from "./cart";
import { RequireUser } from "./require-user";
import { Button } from "./ui/button";
import { Field } from "./ui/field";
import { Textarea } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

export const Checkout = () => <RequireUser>{() => <CheckoutForm />}</RequireUser>;

function CheckoutForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: cart, error: cartError, isFetching } = useCart();
  const { data: addresses } = useAddresses();
  const [picked, setPicked] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState("");
  const attempt = useRef<string | null>(null);
  const addressId = picked ?? addresses?.[0]?.id;

  const place = useMutation({
    mutationFn: (v: CheckoutInput) => api.post<OrderDetailDto>("/checkout", v),
    onSuccess: async (order) => {
      setCoupon(null);
      router.push(`/orders/${order.id}?placed=1`);
      await qc.invalidateQueries({ queryKey: ["cart"] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
    },
    onError: (e) => {
      // After a clear refusal the next press is a new attempt. After a lost connection it's the
      // same one, so the API can recognize an order that did go through.
      if (e instanceof ApiError && e.status >= 400 && e.status < 500) attempt.current = null;
      void qc.invalidateQueries({ queryKey: ["cart"] });
    },
  });

  if (cartError && !cart) return <p className="text-red">{errorMessage(cartError)}</p>;
  if (!cart || !addresses || place.isSuccess) return <Skeleton className="h-96" />;
  if (cart.lines.length === 0) return <EmptyCart />;

  const blocked = !addressId || cart.hasStockIssue || (cart.coupon !== null && !cart.coupon.applied);
  function submit() {
    if (!addressId || !cart) return;
    attempt.current ??= crypto.randomUUID();
    place.mutate({
      addressId,
      paymentMethod: "COD",
      expectedTotal: cart.total,
      idempotencyKey: attempt.current,
      ...(cart.coupon?.applied && { couponCode: cart.coupon.code }),
      ...(note.trim() && { note: note.trim() }),
    });
  }
  const showForm = adding || addresses.length === 0;
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_24rem] lg:gap-16">
      <div className="grid content-start gap-12">
        <section aria-labelledby="where">
          <h2 id="where" className="text-2xl">
            Where should it go?
          </h2>
          <div className="mt-5">
            {showForm ? (
              <AddressForm
                onDone={(a) => {
                  setPicked(a.id);
                  setAdding(false);
                }}
                {...(addresses.length > 0 && { onCancel: () => setAdding(false) })}
              />
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-labelledby="where">
                  {addresses.map((a) => (
                    <label key={a.id} className="flex cursor-pointer gap-3 rounded-[var(--radius)] border-2 p-4 has-checked:border-indigo has-checked:bg-wash">
                      <input type="radio" name="address" className="mt-1.5 size-4 accent-indigo" checked={a.id === addressId} onChange={() => setPicked(a.id)} />
                      <AddressLines a={a} />
                    </label>
                  ))}
                </div>
                <Button variant="outline" className="mt-4" onClick={() => setAdding(true)}>
                  Add another address
                </Button>
              </>
            )}
          </div>
        </section>
        <section aria-labelledby="pay">
          <h2 id="pay" className="text-2xl">
            How will you pay?
          </h2>
          <div className="mt-5 rounded-[var(--radius)] border-2 border-indigo bg-wash p-4">
            <p className="font-medium">Cash on delivery</p>
            <p className="text-soft">Hand {formatMoney(cart.total)} to the courier when your order arrives.</p>
          </div>
        </section>
        <Field label="Note for the courier (optional)">{(a) => <Textarea {...a} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
      <section aria-labelledby="order" className="grid content-start gap-5 self-start bg-wash p-6 lg:sticky lg:top-28">
        <div className="flex items-baseline justify-between">
          <h2 id="order" className="text-2xl">
            Your order
          </h2>
          <Link href="/cart" className="link">
            Edit
          </Link>
        </div>
        <ul className="grid gap-3">
          {cart.lines.map((l) => (
            <li key={l.variantId} className="flex gap-3">
              {l.imageUrl && <img src={l.imageUrl} alt="" className="h-16 w-[3.2rem] object-cover" />}
              <span className="min-w-0 grow">
                {l.name}
                <span className="block text-soft">
                  {[options(l), `Qty ${l.quantity}`].filter(Boolean).join(", ")}
                </span>
                {l.quantity > l.available && <span className="block text-red">{l.available ? `Only ${l.available} left` : "Sold out"}</span>}
              </span>
              <span className="font-medium">{formatMoney(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <CouponForm cart={cart} />
        <Totals cart={cart} />
        {place.error && (
          <p role="alert" className="border-l-4 border-red bg-white px-4 py-3">
            {errorMessage(place.error)}
          </p>
        )}
        <Button size="lg" disabled={blocked || place.isPending || isFetching} onClick={submit}>
          {place.isPending ? "Placing your order" : "Place order"}
        </Button>
        {!addressId && <p className="text-soft">Save a delivery address to place your order.</p>}
      </section>
    </div>
  );
}
