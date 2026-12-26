"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { type AddressDto, type ChangePasswordInput, type DeviceSessionDto, type SessionDto, type UserDto, changePasswordSchema, updateProfileSchema } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { applyServerErrors } from "@/lib/form";
import { formatDateTime } from "@/lib/utils";
import { becomeGuest, startSession, useSession } from "@/stores/session";
import { AddressForm, AddressLines, useAddresses } from "./address";
import { announceSignOut } from "./providers";
import { RequireUser } from "./require-user";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Dialog, DialogContent } from "./ui/dialog";
import { Field } from "./ui/field";
import { Input } from "./ui/input";
import { Skeleton } from "./ui/skeleton";

export const Account = () => (
  <RequireUser>
    {(user) => (
      <div className="grid gap-12">
        <Profile user={user} />
        <Addresses />
        <Password />
        <Devices />
      </div>
    )}
  </RequireUser>
);
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-5 border-t-2 pt-6 md:grid-cols-[14rem_1fr]">
      <h2 className="text-2xl">{title}</h2>
      <div>{children}</div>
    </section>
  );
}
function Profile({ user }: { user: UserDto }) {
  const form = useForm<{ name: string }>({ resolver: zodResolver(updateProfileSchema), defaultValues: { name: user.name } });
  const save = useMutation({
    mutationFn: (v: { name: string }) => api.patch<UserDto>("/me", v),
    onSuccess: (u) => {
      useSession.setState({ user: u });
      toast.success("Name saved");
    },
    onError: (e) => applyServerErrors(form, e),
  });
  return (
    <Section title="You">
      <form noValidate className="grid max-w-md gap-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Name" error={form.formState.errors.name?.message}>
          {(a) => <Input {...a} autoComplete="name" {...form.register("name")} />}
        </Field>
        <p>
          <span className="block font-medium">Email</span>
          {user.email}
        </p>
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Save name
        </Button>
      </form>
    </Section>
  );
}
function Addresses() {
  const { data, error } = useAddresses();
  const [editing, setEditing] = useState<AddressDto | "new" | null>(null);
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/addresses/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["addresses"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Section title="Addresses">
      {error && <p className="text-red">{errorMessage(error)}</p>}
      {!data && !error && <Skeleton className="h-24" />}
      <ul className="grid gap-4 sm:grid-cols-2">
        {data?.map((a) => (
          <li key={a.id} className="rounded-[var(--radius)] border-2 p-4">
            <AddressLines a={a} />
            <div className="mt-3 flex items-center gap-4">
              <button type="button" className="link" onClick={() => setEditing(a)}>
                Edit
              </button>
              <button type="button" className="link" disabled={remove.isPending} onClick={() => remove.mutate(a.id)}>
                Delete
              </button>
              {a.isDefault && <Badge className="ml-auto">Default</Badge>}
            </div>
          </li>
        ))}
      </ul>
      <Button variant="outline" className="mt-4" onClick={() => setEditing("new")}>
        Add an address
      </Button>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent title={editing === "new" ? "Add an address" : "Edit address"}>
          {editing && <AddressForm {...(editing !== "new" && { address: editing })} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </Section>
  );
}
function Password() {
  const form = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema), defaultValues: { currentPassword: "", newPassword: "" } });
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: async (v: ChangePasswordInput) => startSession(await api.post<SessionDto>("/auth/change-password", v)),
    onSuccess: () => {
      form.reset();
      void qc.invalidateQueries({ queryKey: ["devices"] });
      toast.success("Password changed. Other devices were signed out.");
    },
    onError: (e) => applyServerErrors(form, e),
  });
  const { errors } = form.formState;
  return (
    <Section title="Password">
      <form method="post" noValidate className="grid max-w-md gap-4" onSubmit={form.handleSubmit((v) => save.mutate(v))}>
        <Field label="Current password" error={errors.currentPassword?.message}>
          {(a) => <Input {...a} type="password" autoComplete="current-password" {...form.register("currentPassword")} />}
        </Field>
        <Field label="New password" error={errors.newPassword?.message} hint="At least 10 characters, with an uppercase letter, a lowercase letter and a number">
          {(a) => <Input {...a} type="password" autoComplete="new-password" {...form.register("newPassword")} />}
        </Field>
        <Button type="submit" className="justify-self-start" disabled={save.isPending}>
          Change password
        </Button>
      </form>
    </Section>
  );
}
const deviceName = (ua: string | null) => {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : null;
  return os ? `${browser} on ${os}` : browser;
};
function Devices() {
  const qc = useQueryClient();
  const router = useRouter();
  const { data, error } = useQuery({ queryKey: ["devices"], queryFn: () => api.get<DeviceSessionDto[]>("/auth/sessions") });
  const end = useMutation({
    mutationFn: (id: string) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["devices"] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  const endAll = useMutation({
    mutationFn: () => api.post("/auth/logout-all"),
    onSuccess: () => {
      announceSignOut();
      becomeGuest();
      router.push("/login");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Section title="Signed-in devices">
      {error && <p className="text-red">{errorMessage(error)}</p>}
      <ul>
        {data?.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-4 border-b py-3 first:pt-0">
            <span>
              <span className="font-medium">{deviceName(d.userAgent)}</span>
              <span className="block text-soft">{d.current ? "This device" : `Last used ${formatDateTime(d.lastUsedAt)}`}</span>
            </span>
            {!d.current && (
              <Button variant="outline" size="sm" disabled={end.isPending} onClick={() => end.mutate(d.id)}>
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button variant="danger" className="mt-5" disabled={endAll.isPending} onClick={() => endAll.mutate()}>
        Sign out everywhere
      </Button>
    </Section>
  );
}
