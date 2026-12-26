import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage, LoginForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export default function Page() {
  return (
    <AuthPage title="Sign in">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthPage>
  );
}
