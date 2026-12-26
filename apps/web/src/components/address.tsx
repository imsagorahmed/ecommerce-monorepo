"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { type AddressDto, type SaveAddressInput, saveAddressSchema } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Path, useForm } from "react-hook-form";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { applyServerErrors } from "@/lib/form";
import { Button } from "./ui/button";
import { Check, Field } from "./ui/field";
import { Input } from "./ui/input";

export const useAddresses = () => useQuery({ queryKey: ["addresses"], queryFn: () => api.get<AddressDto[]>("/addresses") });

export function AddressLines({ a }: { a: Omit<AddressDto, "id" | "isDefault"> }) {
  return (
    <address className="not-italic">
      <span className="font-medium">{a.fullName}</span>
      <br />
      {a.line1}
      {a.line2 && <>, {a.line2}</>}
      <br />
      {a.city} {a.postcode}
      <br />
      {a.phone}
    </address>
  );
}

const fields: [Path<SaveAddressInput>, string, string, string?][] = [
  ["fullName", "Full name", "name", "sm:col-span-2"],
  ["phone", "Mobile number", "tel", "sm:col-span-2"],
  ["line1", "House, road and area", "address-line1", "sm:col-span-2"],
  ["line2", "Flat, floor or landmark (optional)", "address-line2", "sm:col-span-2"],
  ["city", "City or district", "address-level2"],
  ["postcode", "Postcode", "postal-code"],
];
export function AddressForm({ address, onDone, onCancel }: { address?: AddressDto; onDone: (a: AddressDto) => void; onCancel?: () => void }) {
  const qc = useQueryClient();
  const form = useForm<SaveAddressInput>({
    resolver: zodResolver(saveAddressSchema),
    defaultValues: {
      fullName: address?.fullName ?? "", phone: address?.phone ?? "", line1: address?.line1 ?? "", line2: address?.line2 ?? "",
      city: address?.city ?? "", postcode: address?.postcode ?? "", isDefault: address?.isDefault ?? false,
    },
  });
  const save = useMutation({
    mutationFn: (v: SaveAddressInput) => (address ? api.put<AddressDto>(`/addresses/${address.id}`, v) : api.post<AddressDto>("/addresses", v)),
    onSuccess: async (a) => {
      await qc.invalidateQueries({ queryKey: ["addresses"] });
      toast.success("Address saved");
      onDone(a);
    },
    onError: (e) => applyServerErrors(form, e),
  });
  return (
    <form
      noValidate
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.stopPropagation();
        void form.handleSubmit((v) => save.mutate(v))(e);
      }}
    >
      {fields.map(([name, label, auto, className]) => (
        <Field key={name} label={label} error={form.formState.errors[name]?.message} {...(className && { className })}>
          {(a) => <Input {...a} autoComplete={auto} inputMode={name === "phone" ? "tel" : name === "postcode" ? "numeric" : undefined} {...form.register(name)} />}
        </Field>
      ))}
      {!address?.isDefault && <Check label="Use as my default address" className="sm:col-span-2" {...form.register("isDefault")} />}
      <div className="flex gap-3 sm:col-span-2">
        <Button type="submit" disabled={save.isPending}>
          Save address
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
