"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  type LoginInput, type RegisterInput, type ResetPasswordInput, type SessionDto, type VerifyEmailInput,
  emailOnlySchema, loginSchema, registerSchema, resetPasswordSchema, verifyEmailSchema,
} from "@repo/shared";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { type FieldValues, type Path, type UseFormReturn, useForm } from "react-hook-form";
import { toast } from "sonner";
import { ApiError, api, errorMessage } from "@/lib/api";
import { applyServerErrors } from "@/lib/form";
import { safePath } from "@/lib/utils";
import { becomeGuest, startSession, useSession } from "@/stores/session";
import { Button } from "./ui/button";
import { Field } from "./ui/field";
import { Input } from "./ui/input";

const PASSWORD_HINT = "At least 10 characters, with an uppercase letter, a lowercase letter and a number";

export function AuthPage({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="wrap max-w-[32rem] pt-14">
      <h1 className="text-4xl">{title}</h1>
      {intro && <p className="mt-3 text-lg text-soft">{intro}</p>}
      <div className="mt-8">{children}</div>
    </div>
  );
}
function TextField<T extends FieldValues>({ form, name, label, hint, ...props }: { form: UseFormReturn<T>; name: Path<T>; label: string; hint?: string } & Omit<React.ComponentProps<"input">, "form" | "name">) {
  const error = form.getFieldState(name, form.formState).error?.message;
  return (
    <Field label={label} error={error} {...(hint && { hint })}>
      {(a) => <Input {...a} {...props} {...form.register(name)} />}
    </Field>
  );
}
const Notice = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="border-l-4 border-red bg-[#fdf0ef] px-4 py-3">
    {children}
  </p>
);
function useNext() {
  return safePath(useSearchParams().get("next"));
}

export function LoginForm() {
  const next = useNext();
  const router = useRouter();
  const status = useSession((s) => s.status);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const login = useMutation({
    mutationFn: async (v: LoginInput) => startSession(await api.post<SessionDto>("/auth/login", v)),
    onError: () => form.resetField("password", { defaultValue: "" }),
  });
  useEffect(() => {
    if (status === "user") router.replace(next);
  }, [status, next, router]);
  const unverified = login.error instanceof ApiError && login.error.code === "EMAIL_NOT_VERIFIED";
  const resend = useMutation({
    mutationFn: () => api.post<{ message: string }>("/auth/resend-verification", { email: form.getValues("email") }),
    onSuccess: (r) => toast.success(r.message),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <form method="post" className="grid gap-5" noValidate onSubmit={form.handleSubmit((v) => login.mutate(v))}>
      {login.error && (
        <Notice>
          {errorMessage(login.error)}{" "}
          {unverified && (
            <button type="button" className="underline" disabled={resend.isPending} onClick={() => resend.mutate()}>
              Send a new link
            </button>
          )}
        </Notice>
      )}
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
      <TextField form={form} name="password" label="Password" type="password" autoComplete="current-password" />
      <Button type="submit" size="lg" disabled={login.isPending}>
        Sign in
      </Button>
      <div className="flex flex-wrap justify-between gap-3">
        <Link href="/forgot-password" className="link">
          Forgot your password?
        </Link>
        <Link href="/register" className="link">
          Create an account
        </Link>
      </div>
    </form>
  );
}

export function RegisterForm() {
  const form = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { name: "", email: "", password: "" } });
  const save = useMutation({ mutationFn: (v: RegisterInput) => api.post<{ message: string }>("/auth/register", v), onError: (e) => applyServerErrors(form, e) });
  if (save.isSuccess)
    return (
      <div role="status" className="grid gap-3 text-lg">
        <p>
          We&apos;ve sent an email to <strong className="font-semibold">{save.variables.email.trim()}</strong>. Open the link in it to confirm your address and sign in.
        </p>
        <p className="text-soft">Nothing there after a few minutes? Look in your spam folder, or register again to get a new link.</p>
      </div>
    );
  return (
    <form method="post" className="grid gap-5" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <TextField form={form} name="name" label="Your name" autoComplete="name" />
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
      <TextField form={form} name="password" label="Password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} />
      <Button type="submit" size="lg" disabled={save.isPending}>
        Create account
      </Button>
      <p>
        Already have an account?{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </form>
  );
}

/** Reads the token after "#", then removes it from the address bar and history. */
function useLinkToken() {
  const [token, setToken] = useState<string | null>();
  useEffect(() => {
    const t = new URLSearchParams(location.hash.slice(1)).get("token");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setToken((had) => had ?? t);
    if (t) history.replaceState(null, "", location.pathname);
  }, []);
  return token;
}
const BadLink = () => (
  <Notice>
    This link is incomplete. Open it again from the email, or{" "}
    <Link href="/login" className="underline">
      go to sign in
    </Link>
    .
  </Notice>
);

export function VerifyEmailForm() {
  const token = useLinkToken();
  if (token === undefined) return null;
  return token ? <VerifyWith token={token} /> : <BadLink />;
}
function VerifyWith({ token }: { token: string }) {
  const router = useRouter();
  const form = useForm<VerifyEmailInput>({ resolver: zodResolver(verifyEmailSchema), defaultValues: { token, password: "" } });
  const save = useMutation({
    mutationFn: async (v: VerifyEmailInput) => startSession(await api.post<SessionDto>("/auth/verify-email", v)),
    onSuccess: () => {
      toast.success("Your email is confirmed and you're signed in");
      router.replace("/");
    },
  });
  return (
    <form method="post" className="grid gap-5" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      {(save.error || form.formState.errors.token) && <Notice>{save.error ? errorMessage(save.error) : "This link isn't valid. Request a new one from the sign-in page."}</Notice>}
      <TextField form={form} name="password" label="Password" type="password" autoComplete="current-password" />
      <Button type="submit" size="lg" disabled={save.isPending}>
        Confirm and sign in
      </Button>
      <Link href="/forgot-password" className="link justify-self-start">
        Forgot your password?
      </Link>
    </form>
  );
}

export function ForgotPasswordForm() {
  const form = useForm<{ email: string }>({ resolver: zodResolver(emailOnlySchema), defaultValues: { email: "" } });
  const save = useMutation({ mutationFn: (v: { email: string }) => api.post<{ message: string }>("/auth/forgot-password", v), onError: (e) => applyServerErrors(form, e) });
  if (save.data)
    return (
      <p role="status" className="text-lg">
        {save.data.message} It works for 30 minutes.
      </p>
    );
  return (
    <form method="post" className="grid gap-5" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" />
      <Button type="submit" size="lg" disabled={save.isPending}>
        Email me a reset link
      </Button>
    </form>
  );
}

export function ResetPasswordForm() {
  const token = useLinkToken();
  if (token === undefined) return null;
  return token ? <ResetWith token={token} /> : <BadLink />;
}
function ResetWith({ token }: { token: string }) {
  const router = useRouter();
  const form = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { token, password: "" } });
  const save = useMutation({
    mutationFn: (v: ResetPasswordInput) => api.post("/auth/reset-password", v),
    onSuccess: () => {
      becomeGuest(); // the reset ended every session, including one open in this browser
      toast.success("Password changed. Sign in with the new one.");
      router.replace("/login");
    },
  });
  return (
    <form method="post" className="grid gap-5" noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      {(save.error || form.formState.errors.token) && <Notice>{save.error ? errorMessage(save.error) : "This link isn't valid. Request a new one."}</Notice>}
      <TextField form={form} name="password" label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} />
      <Button type="submit" size="lg" disabled={save.isPending}>
        Change password
      </Button>
    </form>
  );
}
