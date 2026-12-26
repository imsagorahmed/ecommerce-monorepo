"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { type AdminProductDto, type AdminProductRowDto, type CategoryDto, type ProductInput, formatMoney, productInputSchema } from "@repo/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { applyServerErrors } from "@/lib/form";
import { useDebounced } from "@/lib/hooks";
import { ConfirmButton } from "../confirm";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Check, Field } from "../ui/field";
import { Input, Select, Textarea } from "../ui/input";
import { Skeleton } from "../ui/skeleton";
import { Table, Td, Th } from "../ui/table";
import { DateField, MoneyField, NumberField, NumberInput, PageTitle, Results, TakaInput, slugify } from "./common";

export function Products() {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [low, setLow] = useState(false);
  const term = useDebounced(q.trim());
  const query = useQuery({
    queryKey: ["admin", "products", page, term, low],
    queryFn: () => api.page<AdminProductRowDto>(`/admin/products?page=${page}${term ? `&q=${encodeURIComponent(term)}` : ""}${low ? "&stock=low" : ""}`),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageTitle title="Products">
        <Button asChild>
          <Link href="/admin/products/new">Add a product</Link>
        </Button>
      </PageTitle>
      <div className="mb-5 flex flex-wrap items-center gap-5">
        <Input type="search" aria-label="Find a product" placeholder="Name or SKU" className="max-w-xs" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
        <Check label="Running low" checked={low} onChange={(e) => (setLow(e.target.checked), setPage(1))} />
      </div>
      <Results query={query} page={page} setPage={setPage} empty="No products match.">
        {(rows) => (
          <Table>
            <thead>
              <tr>
                <Th>Product</Th>
                <Th>Category</Th>
                <Th className="text-right">Price</Th>
                <Th className="text-right">In stock</Th>
                <Th>In the shop</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="relative hover:bg-wash">
                  <Td>
                    <span className="flex items-center gap-3">
                      {p.imageUrl && <img src={p.imageUrl} alt="" className="h-12 w-10 object-cover" />}
                      <Link href={`/admin/products/${p.id}`} className="font-medium after:absolute after:inset-0">
                        {p.name}
                      </Link>
                    </span>
                  </Td>
                  <Td>{p.category}</Td>
                  <Td className="text-right">{formatMoney(p.price)}</Td>
                  <Td className={`text-right ${p.stock === 0 ? "text-red" : ""}`}>{p.stock}</Td>
                  <Td>
                    <span className="flex gap-1.5">
                      <Badge tone={p.isActive ? "green" : "plain"}>{p.isActive ? "Visible" : "Hidden"}</Badge>
                      {p.onSale && <Badge tone="red">On sale</Badge>}
                      {p.isFeatured && <Badge tone="yellow">Featured</Badge>}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Results>
    </>
  );
}

export function EditProduct({ id }: { id?: string }) {
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: () => api.get<CategoryDto[]>("/admin/categories") });
  const product = useQuery({ queryKey: ["admin", "product", id], queryFn: () => api.get<AdminProductDto>(`/admin/products/${id}`), enabled: !!id, staleTime: 0, gcTime: 0 });
  const error = categories.error ?? product.error;
  if (error) return <p className="text-red">{errorMessage(error)}</p>;
  if (!categories.data || (id && (!product.data || product.isFetching))) return <Skeleton className="h-96" />;
  if (categories.data.length === 0)
    return (
      <p className="text-lg">
        Products need a category.{" "}
        <Link href="/admin/categories" className="link">
          Add one first
        </Link>
        .
      </p>
    );
  return <ProductForm key={product.dataUpdatedAt} categories={categories.data} {...(product.data && { product: product.data })} />;
}

const blankVariant = { sku: "", size: null, color: null, colorHex: null, priceAdjustment: 0, stock: 0 };
function ProductForm({ product, categories }: { product?: AdminProductDto; categories: CategoryDto[] }) {
  const router = useRouter();
  const qc = useQueryClient();
  const form = useForm<ProductInput>({
    resolver: zodResolver(productInputSchema),
    defaultValues: product
      ? { ...(({ id: _, ...p }) => p)(product), variants: product.variants.map((v) => ({ ...v, stockWas: v.stock })) }
      : {
          name: "", slug: "", description: "", categoryId: categories[0]!.id, price: 0, isActive: true, isFeatured: false,
          salePercent: null, saleStartsAt: null, saleEndsAt: null, images: [{ url: "", alt: "", color: null }], variants: [blankVariant],
        },
  });
  const { control, register, formState: { errors } } = form;
  const images = useFieldArray({ control, name: "images", keyName: "key" });
  const variants = useFieldArray({ control, name: "variants", keyName: "key" });
  const sale = useWatch({ control, name: "salePercent" });
  const pictures = useWatch({ control, name: "images" });

  const done = () => {
    void qc.invalidateQueries({ queryKey: ["admin"] });
    void qc.invalidateQueries({ queryKey: ["public"] });
    router.push("/admin/products");
  };
  const save = useMutation({
    mutationFn: (v: ProductInput) => (product ? api.put(`/admin/products/${product.id}`, v) : api.post("/admin/products", v)),
    onSuccess: () => {
      toast.success("Product saved");
      done();
    },
    onError: (e) => applyServerErrors(form, e),
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/admin/products/${product!.id}`),
    onSuccess: () => {
      toast.success("Product deleted");
      done();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const orNull = (name: `variants.${number}.${"size" | "color" | "colorHex"}` | `images.${number}.color`) => register(name, { setValueAs: (v: string | null) => v?.trim() || null });
  const small = "text-sm text-red";
  return (
    <form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v), () => toast.error("Some fields need another look."))}>
      <PageTitle title={product ? product.name : "Add a product"}>
        <div className="flex gap-3">
          <Button asChild variant="ghost">
            <Link href="/admin/products">Cancel</Link>
          </Button>
          <Button type="submit" disabled={save.isPending}>
            Save product
          </Button>
        </div>
      </PageTitle>
      <div className="grid gap-10">
        <section className="grid gap-5 lg:grid-cols-2">
          <Field label="Name" error={errors.name?.message}>
            {(a) => (
              <Input
                {...a}
                {...register("name", {
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => !product && !form.getFieldState("slug").isDirty && form.setValue("slug", slugify(e.target.value)),
                })}
              />
            )}
          </Field>
          <Field label="Web address" error={errors.slug?.message} hint="Shown after /products/">
            {(a) => <Input {...a} {...register("slug")} />}
          </Field>
          <Field label="Description" className="lg:col-span-2" error={errors.description?.message} hint="Leave an empty line between paragraphs">
            {(a) => <Textarea {...a} rows={6} {...register("description")} />}
          </Field>
          <Field label="Category" error={errors.categoryId?.message}>
            {(a) => (
              <Select {...a} {...register("categoryId")}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <MoneyField control={control} name="price" label="Price in taka" />
          <div>
            <Check label="Visible in the shop" {...register("isActive")} />
            <Check label="Featured on the homepage" {...register("isFeatured")} />
          </div>
        </section>

        <section className="border-t-2 pt-6">
          <h2 className="text-xl">Flash sale</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-3">
            <NumberField control={control} name="salePercent" nullable label="Percent off" hint="Leave empty for no sale" />
            {sale !== null && (
              <>
                <DateField control={control} name="saleStartsAt" label="Starts" />
                <DateField control={control} name="saleEndsAt" label="Ends" />
              </>
            )}
          </div>
        </section>

        <section className="border-t-2 pt-6">
          <h2 className="text-xl">Pictures</h2>
          <p className="mt-1 text-soft">Paste the web address of each picture. The first one is used in lists. Name a color to show the picture only for that color.</p>
          {errors.images?.message && <p className={small}>{errors.images.message}</p>}
          <ul className="mt-4 grid gap-4">
            {images.fields.map((f, i) => (
              <li key={f.key} className="grid items-start gap-3 sm:grid-cols-[3.5rem_2fr_2fr_1fr_auto]">
                <div className="h-[4.4rem] w-14 bg-wash">{/^(https:\/\/|\/)/.test(pictures[i]?.url ?? "") && <img src={pictures[i]!.url} alt="" className="size-full object-cover" />}</div>
                <Field label="Picture address" error={errors.images?.[i]?.url?.message}>{(a) => <Input {...a} {...register(`images.${i}.url`)} />}</Field>
                <Field label="What it shows" error={errors.images?.[i]?.alt?.message}>{(a) => <Input {...a} {...register(`images.${i}.alt`)} />}</Field>
                <Field label="Color" error={errors.images?.[i]?.color?.message}>{(a) => <Input {...a} {...orNull(`images.${i}.color`)} />}</Field>
                <div className="flex sm:pt-7">
                  <Button variant="ghost" size="icon" aria-label={`Move picture ${i + 1} up`} disabled={i === 0} onClick={() => images.move(i, i - 1)}><ArrowUp /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Move picture ${i + 1} down`} disabled={i === images.fields.length - 1} onClick={() => images.move(i, i + 1)}><ArrowDown /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Remove picture ${i + 1}`} disabled={images.fields.length === 1} onClick={() => images.remove(i)}><Trash2 /></Button>
                </div>
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => images.append({ url: "", alt: "", color: null })}>
            Add a picture
          </Button>
        </section>

        <section className="border-t-2 pt-6">
          <h2 className="text-xl">Sizes, colors and stock</h2>
          <p className="mt-1 text-soft">One row for each combination you sell. If there&apos;s only one version, leave size and color empty.</p>
          {errors.variants?.message && <p className={small}>{errors.variants.message}</p>}
          <Table className="mt-4 min-w-[46rem]">
            <thead>
              <tr>
                {["SKU", "Size", "Color", "Swatch", "Extra price, taka", "In stock"].map((h) => (
                  <Th key={h}>{h}</Th>
                ))}
                <Th>
                  <span className="sr-only">Remove</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {variants.fields.map((f, i) => {
                const e = errors.variants?.[i];
                const message = e?.sku?.message ?? e?.size?.message ?? e?.color?.message ?? e?.colorHex?.message ?? e?.stock?.message ?? e?.priceAdjustment?.message;
                return (
                  <tr key={f.key}>
                    <Td className="align-top">
                      <Input aria-label={`SKU, row ${i + 1}`} aria-invalid={!!e?.sku} className="uppercase" {...register(`variants.${i}.sku`)} />
                      {message && <p className={small} role="alert">{message}</p>}
                    </Td>
                    <Td className="w-24 align-top"><Input aria-label={`Size, row ${i + 1}`} aria-invalid={!!e?.size} {...orNull(`variants.${i}.size`)} /></Td>
                    <Td className="w-32 align-top"><Input aria-label={`Color, row ${i + 1}`} {...orNull(`variants.${i}.color`)} /></Td>
                    <Td className="w-32 align-top"><Input aria-label={`Swatch, row ${i + 1}`} placeholder="#2A3A8C" aria-invalid={!!e?.colorHex} {...orNull(`variants.${i}.colorHex`)} /></Td>
                    <Td className="w-32 align-top">
                      <Controller control={control} name={`variants.${i}.priceAdjustment`} render={({ field }) => <TakaInput aria-label={`Extra price, row ${i + 1}`} value={field.value} onChange={field.onChange} />} />
                    </Td>
                    <Td className="w-28 align-top">
                      <Controller control={control} name={`variants.${i}.stock`} render={({ field }) => <NumberInput aria-label={`Stock, row ${i + 1}`} value={field.value} onChange={field.onChange} />} />
                    </Td>
                    <Td className="w-12 align-top">
                      <Button variant="ghost" size="icon" aria-label={`Remove row ${i + 1}`} disabled={variants.fields.length === 1} onClick={() => variants.remove(i)}>
                        <Trash2 />
                      </Button>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => variants.append(blankVariant)}>
            Add a row
          </Button>
        </section>

        {product && (
          <section className="border-t-2 pt-6">
            <ConfirmButton title="Delete this product?" text="This can't be undone. Products that have been ordered can't be deleted; hide them instead." action="Delete product" onConfirm={() => remove.mutate()} disabled={remove.isPending}>
              Delete product
            </ConfirmButton>
          </section>
        )}
      </div>
    </form>
  );
}
