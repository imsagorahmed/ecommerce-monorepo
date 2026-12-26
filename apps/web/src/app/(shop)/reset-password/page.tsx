import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage, ResetPasswordForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };
export default function Page() {
  return (
    <AuthPage title="Choose a new password" intro="This signs you out on every device.">
      <Suspense>
        <ResetPasswordForm />
      </Suspense>
    </AuthPage>
  );
}
