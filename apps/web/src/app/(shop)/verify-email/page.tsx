import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage, VerifyEmailForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Confirm your email", robots: { index: false } };
export default function Page() {
  return (
    <AuthPage title="Confirm your email" intro="Enter the password you signed up with to finish.">
      <Suspense>
        <VerifyEmailForm />
      </Suspense>
    </AuthPage>
  );
}
