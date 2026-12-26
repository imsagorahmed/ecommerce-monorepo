"use client";
import type { ApiPage, PageMeta } from "@repo/shared";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import { type Control, Controller, type FieldValues, type Path } from "react-hook-form";
import { errorMessage } from "@/lib/api";
import { Button } from "../ui/button";
import { Field } from "../ui/field";
import { Input } from "../ui/input";
import { Skeleton } from "../ui/skeleton";

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-7 flex min-h-11 flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl">{title}</h1>
      {children}
    </div>
  );
}
/** Loading, error, empty and paging states, once for every list. */
export function Results<T>({ query, page, setPage, empty, children }: { query: UseQueryResult<ApiPage<T>>; page: number; setPage: (n: number) => void; empty: string; children: (rows: T[]) => React.ReactNode }) {
  if (query.error) return <p className="text-red">{errorMessage(query.error)}</p>;
  if (!query.data) return <Skeleton className="h-72" />;
  if (query.data.data.length === 0) return <p className="border-t-2 py-8 text-lg">{empty}</p>;
  return (
    <div className={query.isPlaceholderData ? "opacity-60" : undefined}>
      {children(query.data.data)}
      <Paging meta={query.data.meta} page={page} setPage={setPage} />
    </div>
  );
}
function Paging({ meta, page, setPage }: { meta: PageMeta; page: number; setPage: (n: number) => void }) {
  if (meta.totalPages <= 1) return null;
  return (
    <div className="mt-6 flex items-center gap-4">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
        Previous
      </Button>
      <span>
        Page {page} of {meta.totalPages}
      </span>
      <Button variant="outline" size="sm" disabled={page >= meta.totalPages} onClick={() => setPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

type ControlFor<T extends FieldValues> = Control<T, unknown, FieldValues>;
interface FormFieldProps<T extends FieldValues> {
  control: ControlFor<T>;
  name: Path<T>;
  label: string;
  hint?: string;
  className?: string;
}
/** Shows taka, stores whole paisa. */
export function MoneyField<T extends FieldValues>({ control, name, nullable, ...rest }: FormFieldProps<T> & { nullable?: boolean }) {
  return <Controller control={control} name={name} render={({ field, fieldState }) => (
    <Field {...rest} error={fieldState.error?.message}>
      {(a) => <TakaInput {...a} value={field.value as number | null} nullable={nullable ?? false} onChange={field.onChange} onBlur={field.onBlur} />}
    </Field>
  )} />;
}
export function TakaInput({ value, onChange, nullable, ...props }: { value: number | null; onChange: (paisa: number | null) => void; nullable?: boolean } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [text, setText] = useState(value === null ? "" : String(value / 100));
  return (
    <Input
      {...props}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const t = e.target.value;
        if (!/^\d{0,7}(\.\d{0,2})?$/.test(t)) return;
        setText(t);
        onChange(t === "" ? (nullable ? null : 0) : Math.round(Number(t) * 100));
      }}
    />
  );
}
export function NumberField<T extends FieldValues>({ control, name, nullable, ...rest }: FormFieldProps<T> & { nullable?: boolean }) {
  return <Controller control={control} name={name} render={({ field, fieldState }) => (
    <Field {...rest} error={fieldState.error?.message}>
      {(a) => <NumberInput {...a} value={field.value as number | null} nullable={nullable ?? false} onChange={field.onChange} onBlur={field.onBlur} />}
    </Field>
  )} />;
}
export function NumberInput({ value, onChange, nullable, ...props }: { value: number | null; onChange: (n: number | null) => void; nullable?: boolean } & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  const [text, setText] = useState(value === null ? "" : String(value));
  return (
    <Input
      {...props}
      inputMode="numeric"
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(/\D/g, "").slice(0, 7);
        setText(t);
        onChange(t === "" ? (nullable ? null : 0) : Number(t));
      }}
    />
  );
}
const toLocal = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
/** A date and time in the admin's own time zone, stored as UTC. */
export function DateField<T extends FieldValues>({ control, name, ...rest }: FormFieldProps<T>) {
  return <Controller control={control} name={name} render={({ field, fieldState }) => (
    <Field {...rest} error={fieldState.error?.message}>
      {(a) => (
        <Input
          {...a}
          type="datetime-local"
          value={field.value ? toLocal(field.value as string) : ""}
          onChange={(e) => field.onChange(e.target.value ? new Date(e.target.value).toISOString() : null)}
          onBlur={field.onBlur}
        />
      )}
    </Field>
  )} />;
}
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
