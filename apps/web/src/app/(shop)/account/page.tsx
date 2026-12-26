import type { Metadata } from "next";
import { Account } from "@/components/account";

export const metadata: Metadata = { title: "Details and security", robots: { index: false } };
export default function Page() {
  return (
    <div className="wrap max-w-[60rem] pt-10">
      <h1 className="mb-10 text-4xl sm:text-5xl">Details and security</h1>
      <Account />
    </div>
  );
}
