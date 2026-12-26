"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { type CategoryDto, type CategoryInput, type CouponDto, type CouponInput, categoryInputSchema, couponInputSchema, formatMoney } from "@repo/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { applyServerErrors } from "@/lib/form";
import { formatDate } from "@/lib/utils";
import { ConfirmButton } from "../confirm";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Dialog, DialogContent } from "../ui/dialog";
import { Check, Field } from "../ui/field";
import { Input, Select, Textarea } from "../ui/input";
import { Skeleton } from "../ui/skeleton";
import { Table, Td, Th } from "../ui/table";
import { DateField, MoneyField, NumberField, PageTitle, Results, slugify } from "./common";

function useRemove(path: string, done: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(path),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Deleted");
      done();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

// ---------- categories ----------
export function Categories() {
  const { data, error } = useQuery({ queryKey: ["admin", "categories"], queryFn: () => api.get<CategoryDto[]>("/admin/categories") });
  const [editing, setEditing] = useState<CategoryDto | "new" | null>(null);
  return (
    <>
      <PageTitle title="Categories">
        <Button onClick={() => setEditing("new")}>Add a category</Button>
      </PageTitle>
      {error && <p className="text-red">{errorMessage(error)}</p>}
      {!data && !error && <Skeleton className="h-72" />}
      {data && (
        <Table>
          <thead>
            <tr>
              <Th>Category</Th>
              <Th>Description</Th>
              <Th className="text-right">Visible products</Th>
              <Th>Homepage</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.id} className="relative hover:bg-wash">
                <Td>
                  <button type="button" className="font-medium after:absolute after:inset-0" onClick={() => setEditing(c)}>
                    {c.name}
                  </button>
                </Td>
                <Td className="text-soft">{c.description}</Td>
                <Td className="text-right">{c.productCount}</Td>
                <Td>{c.isFeatured && <Badge tone="yellow">Shown</Badge>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={editing === "new" ? "Add a category" : "Edit category"}>
          {editing && <CategoryForm {...(editing !== "new" && { category: editing })} nextOrder={data?.length ?? 0} done={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
function CategoryForm({ category, nextOrder, done }: { category?: CategoryDto; nextOrder: number; done: () => void }) {
  const qc = useQueryClient();
  const form = useForm<CategoryInput>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: category
      ? { name: category.name, slug: category.slug, description: category.description, imageUrl: category.imageUrl, isFeatured: category.isFeatured, sortOrder: category.sortOrder }
      : { name: "", slug: "", description: "", imageUrl: null, isFeatured: false, sortOrder: nextOrder },
  });
  const { errors } = form.formState;
  const save = useMutation({
    mutationFn: (v: CategoryInput) => (category ? api.put(`/admin/categories/${category.id}`, v) : api.post("/admin/categories", v)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin"] });
      toast.success("Category saved");
      done();
    },
    onError: (e) => applyServerErrors(form, e),
  });
  const remove = useRemove(`/admin/categories/${category?.id}`, done);
  return (
    <form noValidate className="grid gap-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Field label="Name" error={errors.name?.message}>
        {(a) => (
          <Input
            {...a}
            {...form.register("name", {
              onChange: (e: React.ChangeEvent<HTMLInputElement>) => !category && !form.getFieldState("slug").isDirty && form.setValue("slug", slugify(e.target.value)),
            })}
          />
        )}
      </Field>
      <Field label="Web address" error={errors.slug?.message}>{(a) => <Input {...a} {...form.register("slug")} />}</Field>
      <Field label="Description" error={errors.description?.message}>{(a) => <Textarea {...a} rows={2} {...form.register("description")} />}</Field>
      <Field label="Picture address (optional)" error={errors.imageUrl?.message}>
        {(a) => <Input {...a} {...form.register("imageUrl", { setValueAs: (v: string | null) => v?.trim() || null })} />}
      </Field>
      <NumberField control={form.control} name="sortOrder" label="Position" hint="Lower numbers come first" />
      <Check label="Show on the homepage" {...form.register("isFeatured")} />
      <div className="flex justify-between gap-3">
        <Button type="submit" disabled={save.isPending}>
          Save category
        </Button>
        {category && (
          <ConfirmButton title="Delete this category?" text="Only empty categories can be deleted." action="Delete category" onConfirm={() => remove.mutate()} disabled={remove.isPending}>
            Delete
          </ConfirmButton>
        )}
      </div>
    </form>
  );
}

// ---------- coupons ----------
export function Coupons() {
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<CouponDto | "new" | null>(null);
  const query = useQuery({ queryKey: ["admin", "coupons", page], queryFn: () => api.page<CouponDto>(`/admin/coupons?page=${page}`), placeholderData: keepPreviousData });
  const [now] = useState(Date.now);
  const state = (c: CouponDto) =>
    !c.isActive ? <Badge>Off</Badge> : Date.parse(c.endsAt) <= now ? <Badge>Ended</Badge> : Date.parse(c.startsAt) > now ? <Badge tone="blue">Scheduled</Badge> : c.usageLimit !== null && c.usedCount >= c.usageLimit ? <Badge>Used up</Badge> : <Badge tone="green">Active</Badge>;
  return (
    <>
      <PageTitle title="Coupons">
        <Button onClick={() => setEditing("new")}>Add a coupon</Button>
      </PageTitle>
      <Results query={query} page={page} setPage={setPage} empty="No coupons yet.">
        {(rows) => (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Discount</Th>
                <Th>Minimum spend</Th>
                <Th>Ends</Th>
                <Th className="text-right">Used</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="relative hover:bg-wash">
                  <Td>
                    <button type="button" className="font-medium after:absolute after:inset-0" onClick={() => setEditing(c)}>
                      {c.code}
                    </button>
                  </Td>
                  <Td>
                    {c.type === "PERCENT" ? `${c.value}%` : formatMoney(c.value)}
                    {c.maxDiscount !== null && `, up to ${formatMoney(c.maxDiscount)}`}
                  </Td>
                  <Td>{c.minSubtotal ? formatMoney(c.minSubtotal) : "None"}</Td>
                  <Td className="whitespace-nowrap">{formatDate(c.endsAt)}</Td>
                  <Td className="text-right">
                    {c.usedCount}
                    {c.usageLimit !== null && ` of ${c.usageLimit}`}
                  </Td>
                  <Td>{state(c)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Results>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={editing === "new" ? "Add a coupon" : "Edit coupon"}>{editing && <CouponEditor {...(editing !== "new" && { coupon: editing })} done={() => setEditing(null)} />}</DialogContent>
      </Dialog>
    </>
  );
}
function CouponEditor({ coupon, done }: { coupon?: CouponDto; done: () => void }) {
  const qc = useQueryClient();
  const [initial] = useState<CouponInput>(() =>
    coupon
      ? (({ id: _i, usedCount: _u, ...c }) => c)(coupon)
      : {
          code: "", type: "PERCENT", value: 10, minSubtotal: 0, maxDiscount: null, startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(), usageLimit: null, perUserLimit: 1, isActive: true,
        },
  );
  const form = useForm<CouponInput>({ resolver: zodResolver(couponInputSchema), defaultValues: initial });
  const { control, formState: { errors } } = form;
  const type = useWatch({ control, name: "type" });
  const save = useMutation({
    mutationFn: (v: CouponInput) => (coupon ? api.put(`/admin/coupons/${coupon.id}`, v) : api.post("/admin/coupons", v)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "coupons"] });
      toast.success("Coupon saved");
      done();
    },
    onError: (e) => applyServerErrors(form, e),
  });
  const remove = useRemove(`/admin/coupons/${coupon?.id}`, done);
  return (
    <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <Field label="Code" className="sm:col-span-2" error={errors.code?.message}>{(a) => <Input {...a} className="uppercase" {...form.register("code")} />}</Field>
      <Field label="Kind of discount">
        {(a) => (
          <Select {...a} {...form.register("type", { onChange: () => form.setValue("value", type === "PERCENT" ? 100_00 : 10) })}>
            <option value="PERCENT">Percentage</option>
            <option value="FIXED">Amount in taka</option>
          </Select>
        )}
      </Field>
      {type === "PERCENT" ? <NumberField key="p" control={control} name="value" label="Percent off" /> : <MoneyField key="f" control={control} name="value" label="Taka off" />}
      <MoneyField control={control} name="minSubtotal" label="Minimum spend, taka" />
      <MoneyField control={control} name="maxDiscount" nullable label="Largest discount, taka" hint="Leave empty for no cap" />
      <DateField control={control} name="startsAt" label="Starts" />
      <DateField control={control} name="endsAt" label="Ends" />
      <NumberField control={control} name="usageLimit" nullable label="Total uses" hint="Leave empty for no limit" />
      <NumberField control={control} name="perUserLimit" label="Uses per person" />
      <Check label="Active" className="sm:col-span-2" {...form.register("isActive")} />
      <div className="flex justify-between gap-3 sm:col-span-2">
        <Button type="submit" disabled={save.isPending}>
          Save coupon
        </Button>
        {coupon && (
          <ConfirmButton title="Delete this coupon?" text="Coupons that have been used can't be deleted; turn them off instead." action="Delete coupon" onConfirm={() => remove.mutate()} disabled={remove.isPending}>
            Delete
          </ConfirmButton>
        )}
      </div>
    </form>
  );
}
