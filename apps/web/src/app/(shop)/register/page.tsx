import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage, RegisterForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };
export default function Page() {
  return (
    <AuthPage title="Create an account" intro="Track orders, save addresses and keep a wishlist.">
      <Suspense>
        <RegisterForm />
      </Suspense>
    </AuthPage>
  );
}
