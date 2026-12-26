"use client";
import { type AdminReviewDto, type AdminUserDto, type AuditEntryDto, ROLES, type Role } from "@repo/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { useDebounced } from "@/lib/hooks";
import { formatDate, formatDateTime } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { ConfirmButton } from "../confirm";
import { Stars } from "../product-card";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input, Select } from "../ui/input";
import { Table, Td, Th } from "../ui/table";
import { PageTitle, Results } from "./common";

const roleName: Record<Role, string> = { CUSTOMER: "Customer", ADMIN: "Admin", SUPER_ADMIN: "Super admin" };

export function People() {
  const me = useSession((s) => s.user)!;
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const term = useDebounced(q.trim());
  const query = useQuery({
    queryKey: ["admin", "users", page, term, role],
    queryFn: () => api.page<AdminUserDto>(`/admin/users?page=${page}${term && `&q=${encodeURIComponent(term)}`}${role && `&role=${role}`}`),
    placeholderData: keepPreviousData,
  });
  const change = useMutation({
    mutationFn: ({ id, path, body }: { id: string; path: "role" | "blocked"; body: object; done: string }) => api.patch(`/admin/users/${id}/${path}`, body),
    onSuccess: (_, v) => toast.success(v.done),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["admin", "users"] }),
  });
  const boss = me.role === "SUPER_ADMIN";
  return (
    <>
      <PageTitle title="People" />
      <div className="mb-5 flex flex-wrap gap-3">
        <Input type="search" aria-label="Find a person" placeholder="Name or email" className="max-w-xs" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
        <Select aria-label="Role" className="w-auto" value={role} onChange={(e) => (setRole(e.target.value), setPage(1))}>
          <option value="">Everyone</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {roleName[r]}
            </option>
          ))}
        </Select>
      </div>
      <Results query={query} page={page} setPage={setPage} empty="Nobody matches.">
        {(rows) => (
          <Table>
            <thead>
              <tr>
                <Th>Person</Th>
                <Th>Joined</Th>
                <Th className="text-right">Orders</Th>
                <Th>Role</Th>
                <Th>
                  <span className="sr-only">Access</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const self = u.id === me.id;
                return (
                  <tr key={u.id}>
                    <Td>
                      <span className="font-medium">{u.name}</span> {u.blocked && <Badge tone="red">Blocked</Badge>} {!u.emailVerified && <Badge>Email not confirmed</Badge>}
                      <span className="block text-soft">{u.email}</span>
                    </Td>
                    <Td className="whitespace-nowrap">{formatDate(u.createdAt)}</Td>
                    <Td className="text-right">{u.orderCount}</Td>
                    <Td>
                      {boss && !self ? (
                        <Select
                          aria-label={`Role of ${u.name}`}
                          className="w-auto"
                          value={u.role}
                          disabled={change.isPending}
                          onChange={(e) => change.mutate({ id: u.id, path: "role", body: { role: e.target.value }, done: `${u.name} is now ${roleName[e.target.value as Role].toLowerCase()}` })}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {roleName[r]}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        roleName[u.role]
                      )}
                    </Td>
                    <Td className="text-right">
                      {!self && (boss || u.role === "CUSTOMER") &&
                        (u.blocked ? (
                          <Button variant="outline" size="sm" disabled={change.isPending} onClick={() => change.mutate({ id: u.id, path: "blocked", body: { blocked: false }, done: `${u.name} can sign in again` })}>
                            Unblock
                          </Button>
                        ) : (
                          <ConfirmButton size="sm" title={`Block ${u.name}?`} text="They'll be signed out right away and won't be able to sign in or order." action="Block" disabled={change.isPending} onConfirm={() => change.mutate({ id: u.id, path: "blocked", body: { blocked: true }, done: `${u.name} is blocked` })}>
                            Block
                          </ConfirmButton>
                        ))}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Results>
    </>
  );
}

export function AdminReviews() {
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["admin", "reviews", page], queryFn: () => api.page<AdminReviewDto>(`/admin/reviews?page=${page}`), placeholderData: keepPreviousData });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/reviews/${id}`),
    onSuccess: () => {
      toast.success("Review removed");
      return qc.invalidateQueries({ queryKey: ["admin", "reviews"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <>
      <PageTitle title="Reviews" />
      <Results query={query} page={page} setPage={setPage} empty="No reviews yet.">
        {(rows) => (
          <ul className="border-t-2">
            {rows.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-6 border-b py-4">
                <div className="min-w-0">
                  <Stars value={r.rating} />
                  <p className="font-medium">{r.title}</p>
                  <p className="max-w-prose break-words">{r.body}</p>
                  <p className="mt-1 text-soft">
                    {r.author} on{" "}
                    <Link href={`/products/${r.product.slug}`} className="link">
                      {r.product.name}
                    </Link>
                    , {formatDate(r.createdAt)}
                  </p>
                </div>
                <ConfirmButton size="sm" title="Remove this review?" text="It disappears from the shop and the product's rating is recalculated. This can't be undone." action="Remove review" disabled={remove.isPending} onConfirm={() => remove.mutate(r.id)}>
                  Remove
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </Results>
    </>
  );
}

export function Activity() {
  const [page, setPage] = useState(1);
  const query = useQuery({ queryKey: ["admin", "audit", page], queryFn: () => api.page<AuditEntryDto>(`/admin/audit-log?page=${page}&pageSize=50`), placeholderData: keepPreviousData });
  const words = (action: string) => {
    const s = action.replace(/^auth\./, "").replace(/[._]/g, " ");
    return s[0]!.toUpperCase() + s.slice(1);
  };
  return (
    <>
      <PageTitle title="Activity log" />
      <Results query={query} page={page} setPage={setPage} empty="Nothing recorded yet.">
        {(rows) => (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>What</Th>
                <Th>Who</Th>
                <Th>Reference</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</Td>
                  <Td>
                    {words(r.action)} {r.severity === "SECURITY" && <Badge tone="red">Security</Badge>}
                  </Td>
                  <Td>{r.actor ?? "System"}</Td>
                  <Td className="text-sm break-all text-soft">{r.targetId}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Results>
    </>
  );
}
