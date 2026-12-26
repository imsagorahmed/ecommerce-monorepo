import { type OrderDetailDto, formatMoney } from "@repo/shared";
import Link from "next/link";
import { formatDateTime, options } from "@/lib/utils";
import { AddressLines } from "./address";
import { statusName } from "./order-status";

/** Shared by the shopper's order page and the admin's. */
export function OrderDetail({ order, children }: { order: OrderDetailDto; children?: React.ReactNode }) {
  const row = "flex justify-between gap-4";
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_20rem] lg:gap-16">
      <div>
        <ul className="border-t-2">
          {order.items.map((i) => (
            <li key={i.id} className="flex gap-4 border-b py-4">
              {i.imageUrl && <img src={i.imageUrl} alt="" className="h-20 w-16 object-cover" />}
              <div className="grow">
                {i.slug ? (
                  <Link href={`/products/${i.slug}`} className="font-medium hover:underline">
                    {i.name}
                  </Link>
                ) : (
                  <span className="font-medium">{i.name}</span>
                )}
                <p className="text-soft">{options(i)}</p>
                <p className="text-soft">
                  {i.quantity} × {formatMoney(i.unitPrice)}
                </p>
              </div>
              <span className="font-medium">{formatMoney(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-5 ml-auto grid max-w-xs gap-1.5">
          <div className={row}>
            <dt>Items</dt>
            <dd>{formatMoney(order.subtotal)}</dd>
          </div>
          {order.discount > 0 && (
            <div className={`${row} text-green`}>
              <dt>Discount {order.couponCode && `(${order.couponCode})`}</dt>
              <dd>−{formatMoney(order.discount)}</dd>
            </div>
          )}
          <div className={row}>
            <dt>Delivery</dt>
            <dd>{order.shipping ? formatMoney(order.shipping) : "Free"}</dd>
          </div>
          <div className={`${row} border-t-2 border-ink pt-2 text-xl font-semibold`}>
            <dt>Total</dt>
            <dd>{formatMoney(order.total)}</dd>
          </div>
        </dl>
      </div>
      <div className="grid content-start gap-8">
        {children}
        <section>
          <h2 className="text-xl">Progress</h2>
          <ol className="mt-3 ml-1.5 border-l-2">
            {order.events.map((e, i) => (
              <li key={`${e.status}${e.createdAt}`} className="relative pb-4 pl-5 last:pb-0">
                <span className={`absolute top-1.5 -left-[7px] size-3 rounded-full ${i === order.events.length - 1 ? "bg-indigo" : "bg-line"}`} aria-hidden />
                <span className="font-medium">{statusName[e.status]}</span>
                <span className="block text-soft">{formatDateTime(e.createdAt)}</span>
                {e.note && <span className="block">{e.note}</span>}
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="text-xl">Deliver to</h2>
          <div className="mt-3">
            <AddressLines a={order.address} />
          </div>
          {order.note && <p className="mt-2 text-soft">Note: {order.note}</p>}
        </section>
        <section>
          <h2 className="text-xl">Payment</h2>
          <p className="mt-3">Cash on delivery, {order.paymentStatus === "PAID" ? "paid" : order.status === "CANCELLED" ? "nothing to pay" : "not paid yet"}</p>
        </section>
      </div>
    </div>
  );
}
