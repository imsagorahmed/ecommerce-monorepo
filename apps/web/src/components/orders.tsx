"use client";
import { CUSTOMER_CANCELLABLE, type OrderDetailDto, type OrderSummaryDto, formatMoney } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import { ConfirmButton } from "./confirm";
import { OrderDetail } from "./order-detail";
import { StatusBadge } from "./order-status";
import { RequireUser } from "./require-user";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";

export const Orders = () => <RequireUser>{() => <List />}</RequireUser>;
function List() {
  const [page, setPage] = useState(1);
  const { data, error } = useQuery({ queryKey: ["orders", page], queryFn: () => api.page<OrderSummaryDto>(`/orders?page=${page}`) });
  if (error) return <p className="text-red">{errorMessage(error)}</p>;
  if (!data) return <Skeleton className="h-64" />;
  if (data.meta.total === 0)
    return (
      <>
        <p className="text-lg">You haven&apos;t ordered anything yet.</p>
        <Button asChild className="mt-4">
          <Link href="/products">Browse products</Link>
        </Button>
      </>
    );
  return (
    <>
      <ul className="border-t-2">
        {data.data.map((o) => (
          <li key={o.id} className="relative grid grid-cols-2 items-center gap-x-4 gap-y-1 border-b py-4 hover:bg-wash sm:grid-cols-[1fr_1fr_1fr_auto]">
            <Link href={`/orders/${o.id}`} className="font-medium after:absolute after:inset-0">
              {o.number}
            </Link>
            <span className="text-right text-soft sm:text-left">{formatDate(o.createdAt)}</span>
            <span>
              <StatusBadge status={o.status} />
            </span>
            <span className="text-right">
              {formatMoney(o.total)}, {o.itemCount} {o.itemCount === 1 ? "item" : "items"}
            </span>
          </li>
        ))}
      </ul>
      {data.meta.totalPages > 1 && (
        <div className="mt-6 flex items-center gap-3">
          <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Newer
          </Button>
          <Button variant="outline" disabled={page === data.meta.totalPages} onClick={() => setPage(page + 1)}>
            Older
          </Button>
        </div>
      )}
    </>
  );
}
export const Order = ({ id }: { id: string }) => <RequireUser>{() => <One id={id} />}</RequireUser>;
function One({ id }: { id: string }) {
  const placed = useSearchParams().get("placed") === "1";
  const qc = useQueryClient();
  const { data: order, error } = useQuery({ queryKey: ["orders", "one", id], queryFn: () => api.get<OrderDetailDto>(`/orders/${id}`) });
  const cancel = useMutation({
    mutationFn: () => api.post<OrderDetailDto>(`/orders/${id}/cancel`),
    onSuccess: (o) => {
      qc.setQueryData(["orders", "one", id], o);
      void qc.invalidateQueries({ queryKey: ["orders"] });
      toast.success("Order cancelled");
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      void qc.invalidateQueries({ queryKey: ["orders", "one", id] });
    },
  });
  if (error) return <p className="text-lg text-red">{errorMessage(error)}</p>;
  if (!order) return <Skeleton className="h-96" />;
  return (
    <>
      {placed && order.status === "PENDING" && (
        <div className="mb-10 bg-yellow p-6 text-lg" role="status">
          <p className="font-display text-3xl font-bold">Thank you. We have your order.</p>
          <p className="mt-2">We&apos;ll email you when it ships. Please have {formatMoney(order.total)} ready in cash.</p>
        </div>
      )}
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <h1 className="text-4xl">Order {order.number}</h1>
        <StatusBadge status={order.status} />
      </div>
      <OrderDetail order={order}>
        {CUSTOMER_CANCELLABLE.includes(order.status) && (
          <ConfirmButton title="Cancel this order?" text="We'll stop preparing it and won't charge you anything." action="Cancel order" keep="Keep order" onConfirm={() => cancel.mutate()} disabled={cancel.isPending} className="justify-self-start">
            Cancel order
          </ConfirmButton>
        )}
      </OrderDetail>
    </>
  );
}
