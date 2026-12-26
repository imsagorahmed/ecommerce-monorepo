import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage, ForgotPasswordForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };
export default function Page() {
  return (
    <AuthPage title="Reset your password" intro="Enter your email and we will send you a link.">
      <Suspense>
        <ForgotPasswordForm />
      </Suspense>
    </AuthPage>
  );
}
