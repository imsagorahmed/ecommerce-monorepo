"use client";
import { type AdminOrderDto, type AdminOrderRowDto, ORDER_STATUSES, ORDER_TRANSITIONS, type OrderStatus, formatMoney } from "@repo/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";
import { formatDateTime } from "@/lib/utils";
import { ConfirmButton } from "../confirm";
import { OrderDetail } from "../order-detail";
import { StatusBadge, statusName } from "../order-status";
import { Button } from "../ui/button";
import { Input, Select } from "../ui/input";
import { Skeleton } from "../ui/skeleton";
import { Table, Td, Th } from "../ui/table";
import { PageTitle, Results } from "./common";

export function AdminOrders() {
  const router = useRouter();
  const wanted = useSearchParams().get("status");
  const status = ORDER_STATUSES.find((s) => s === wanted) ?? "";
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const term = useDebounced(q.trim());
  const query = useQuery({
    queryKey: ["admin", "orders", page, status, term],
    queryFn: () => api.page<AdminOrderRowDto>(`/admin/orders?page=${page}${status && `&status=${status}`}${term && `&q=${encodeURIComponent(term)}`}`),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageTitle title="Orders" />
      <div className="mb-5 flex flex-wrap gap-3">
        <Input type="search" aria-label="Find an order" placeholder="Order number, email or phone" className="max-w-xs" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
        <Select aria-label="Status" className="w-auto" value={status} onChange={(e) => (setPage(1), router.replace(`/admin/orders${e.target.value ? `?status=${e.target.value}` : ""}`))}>
          <option value="">Any status</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusName[s]}
            </option>
          ))}
        </Select>
      </div>
      <Results query={query} page={page} setPage={setPage} empty="No orders match.">
        {(rows) => (
          <Table>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Placed</Th>
                <Th>Status</Th>
                <Th className="text-right">Total</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} className="relative hover:bg-wash">
                  <Td>
                    <Link href={`/admin/orders/${o.id}`} className="font-medium whitespace-nowrap after:absolute after:inset-0">
                      {o.number}
                    </Link>
                  </Td>
                  <Td>
                    {o.customer.name}
                    <span className="block text-soft">{o.customer.email}</span>
                  </Td>
                  <Td className="whitespace-nowrap">{formatDateTime(o.createdAt)}</Td>
                  <Td><StatusBadge status={o.status} /></Td>
                  <Td className="text-right">{formatMoney(o.total)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Results>
    </>
  );
}

const actions: Partial<Record<OrderStatus, string>> = { CONFIRMED: "Confirm order", SHIPPED: "Mark as shipped", DELIVERED: "Mark as delivered and paid" };
export function AdminOrder({ id }: { id: string }) {
  const qc = useQueryClient();
  const key = ["admin", "order", id];
  const { data: order, error } = useQuery({ queryKey: key, queryFn: () => api.get<AdminOrderDto>(`/admin/orders/${id}`) });
  const move = useMutation({
    mutationFn: (status: OrderStatus) => api.patch<AdminOrderDto>(`/admin/orders/${id}/status`, { status }),
    onSuccess: (o) => {
      qc.setQueryData(key, o);
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "analytics"] });
      toast.success(`Order is now ${statusName[o.status].toLowerCase()}`);
    },
    onError: (e) => {
      toast.error(errorMessage(e));
      void qc.invalidateQueries({ queryKey: key });
    },
  });
  if (error) return <p className="text-red">{errorMessage(error)}</p>;
  if (!order) return <Skeleton className="h-96" />;
  const next = ORDER_TRANSITIONS[order.status];
  return (
    <>
      <PageTitle title={`Order ${order.number}`}>
        <StatusBadge status={order.status} />
      </PageTitle>
      <OrderDetail order={order}>
        {next.length > 0 && (
          <div className="grid gap-3 bg-wash p-5">
            {next.filter((s) => s !== "CANCELLED").map((s) => (
              <Button key={s} disabled={move.isPending} onClick={() => move.mutate(s)}>
                {actions[s]}
              </Button>
            ))}
            {next.includes("CANCELLED") && (
              <ConfirmButton title="Cancel this order?" text="Its items go back into stock and the customer is told by email." action="Cancel order" keep="Keep order" disabled={move.isPending} onConfirm={() => move.mutate("CANCELLED")}>
                Cancel order
              </ConfirmButton>
            )}
          </div>
        )}
        <section>
          <h2 className="text-xl">Customer</h2>
          <p className="mt-3 break-words">
            {order.customer.name}
            <br />
            <a href={`mailto:${order.customer.email}`} className="link">
              {order.customer.email}
            </a>
          </p>
        </section>
      </OrderDetail>
    </>
  );
}
