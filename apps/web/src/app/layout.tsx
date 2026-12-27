import { STORE_NAME } from "@repo/shared";
import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Providers } from "@/components/providers";
import { siteUrl } from "@/lib/server-api";
import "./globals.css";

const description = "Men's shirts, T-shirts, polos, pants, panjabis and winter jackets. Cash on delivery anywhere in Bangladesh.";
export const generateMetadata = (): Metadata => ({
  metadataBase: new URL(siteUrl()),
  title: { default: `${STORE_NAME}: men's clothing in Bangladesh`, template: `%s | ${STORE_NAME}` },
  description,
  openGraph: { siteName: STORE_NAME, type: "website", locale: "en_BD", description },
});
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // the security policy carries a per-request nonce, so pages render per request
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
