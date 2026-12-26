"use client";
import { type AnalyticsDto, formatMoney } from "@repo/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { StatusBadge } from "../order-status";
import { Select } from "../ui/input";
import { Skeleton } from "../ui/skeleton";
import { PageTitle } from "./common";

const dayName = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const label = (d: string) => dayName.format(new Date(`${d}T00:00:00Z`));

export function Overview() {
  const [days, setDays] = useState(30);
  const { data, error } = useQuery({ queryKey: ["admin", "analytics", days], queryFn: () => api.get<AnalyticsDto>(`/admin/analytics?days=${days}`), placeholderData: keepPreviousData });
  return (
    <>
      <PageTitle title="Overview">
        <Select aria-label="Period" className="w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90].map((d) => (
            <option key={d} value={d}>
              Last {d} days
            </option>
          ))}
        </Select>
      </PageTitle>
      {error && <p className="text-red">{errorMessage(error)}</p>}
      {!data && !error && <Skeleton className="h-96" />}
      {data && (
        <div className="grid gap-12">
          <section aria-labelledby="sales">
            <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
              <div>
                <h2 id="sales" className="font-sans text-base font-normal tracking-normal text-soft [font-stretch:100%]">
                  Sales, not counting cancelled orders
                </h2>
                <p className="font-display text-5xl font-bold">{formatMoney(data.revenue)}</p>
              </div>
              {[["Orders", data.orders], ["Average order", formatMoney(data.averageOrder)], ["New customers", data.newCustomers]].map(([k, v]) => (
                <p key={k}>
                  <span className="block text-soft">{k}</span>
                  <span className="font-display text-2xl font-bold">{v}</span>
                </p>
              ))}
            </div>
            <SalesChart daily={data.daily} />
          </section>
          <div className="grid gap-12 lg:grid-cols-3">
            <section>
              <h2 className="text-xl">Best sellers</h2>
              {data.topProducts.length === 0 && <p className="mt-3 text-soft">No sales in this period.</p>}
              <ol className="mt-3">
                {data.topProducts.map((p) => (
                  <li key={p.name} className="flex justify-between gap-4 border-b py-2.5">
                    <span>
                      {p.name}
                      <span className="block text-soft">{p.units} sold</span>
                    </span>
                    <span className="font-medium">{formatMoney(p.revenue)}</span>
                  </li>
                ))}
              </ol>
            </section>
            <section>
              <h2 className="text-xl">Orders by status</h2>
              <ul className="mt-3">
                {data.ordersByStatus.map((s) => (
                  <li key={s.status} className="border-b">
                    <Link href={`/admin/orders?status=${s.status}`} className="flex items-center justify-between py-2.5 hover:bg-wash">
                      <StatusBadge status={s.status} />
                      <span className="font-medium">{s.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h2 className="text-xl">Running low</h2>
              {data.lowStock.length === 0 && <p className="mt-3 text-soft">Everything is well stocked.</p>}
              <ul className="mt-3">
                {data.lowStock.map((v) => (
                  <li key={v.sku} className="border-b">
                    <Link href={`/admin/products/${v.productId}`} className="flex justify-between gap-4 py-2.5 hover:bg-wash">
                      <span>
                        {v.name}
                        <span className="block text-soft">{v.sku}</span>
                      </span>
                      <span className={v.stock === 0 ? "font-medium text-red" : "font-medium"}>{v.stock === 0 ? "Sold out" : `${v.stock} left`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function SalesChart({ daily }: { daily: AnalyticsDto["daily"] }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(...daily.map((d) => d.revenue), 1);
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * 10 ** Math.floor(Math.log10(max))).find((v) => v >= max) ?? max;
  const picked = at === null ? undefined : daily[at];
  return (
    <figure className="mt-6">
      <p className="h-7 text-soft" aria-live="polite">
        {picked ? (
          <>
            <span className="font-medium text-ink">{label(picked.date)}:</span> {formatMoney(picked.revenue)} from {picked.orders} {picked.orders === 1 ? "order" : "orders"}
          </>
        ) : (
          "Point at a day to see its sales"
        )}
      </p>
      <div className="relative mt-2 h-56" onPointerLeave={() => setAt(null)}>
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute inset-x-0 border-t" style={{ top: `${(1 - f) * 100}%` }}>
            <span className="absolute right-0 -translate-y-full text-sm text-soft">{f > 0 && formatMoney(nice * f)}</span>
          </div>
        ))}
        <div className="absolute inset-y-0 right-20 left-0 flex items-end">
          {daily.map((d, i) => (
            <div key={d.date} className="flex h-full flex-1 items-end px-px" onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
              <div className={`mx-auto w-full max-w-6 rounded-t-[3px] ${at === i ? "bg-ink" : "bg-indigo"}`} style={{ height: d.revenue ? `max(3px, ${(d.revenue / nice) * 100}%)` : 0 }} />
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-2 mr-20 flex justify-between text-sm text-soft">
        <span>{label(daily[0]!.date)}</span>
        <span>{label(daily.at(-1)!.date)}</span>
      </figcaption>
      <table className="sr-only">
        <caption>Sales by day</caption>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <th scope="row">{label(d.date)}</th>
              <td>{formatMoney(d.revenue)}</td>
              <td>{d.orders} orders</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
