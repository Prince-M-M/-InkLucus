import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource-variable/inter";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/literata";
import "@fontsource-variable/literata/wght-italic.css";
import { currentUser } from "@/lib/auth";
import { FLASH_COOKIE } from "@/lib/form";
import { config } from "@/lib/config";
import { Toast } from "@/components/Toast";
import { PwaRegister } from "@/components/PwaRegister";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { AutoCloseMenus } from "@/components/AutoCloseMenus";
import { Suspense } from "react";
import "./globals.css";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(config().APP_URL),
    title: { default: "InkLucus · Stories worth reading", template: "%s · InkLucus" },
    description: "Stories without borders. Explore novels, poetry and serials in your heart language. Read anywhere, offline or online, and listen on the go.",
    manifest: "/manifest.webmanifest",
    icons: { icon: [{ url: "/favicon.ico", sizes: "any" }, { url: "/icon-192.png", type: "image/png", sizes: "192x192" }], apple: "/apple-touch-icon.png" },
    openGraph: { siteName: "InkLucus", type: "website", images: [{ url: "/brand/logo-square.png", width: 512, height: 512 }] },
  };
}
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f4" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1019" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  const flashPayload = (await cookies()).get(FLASH_COOKIE)?.value;
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
        <SiteHeader user={user ? { displayName: user.displayName, role: user.role } : null} />
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
        <SiteFooter />
        <Toast payload={flashPayload} />
        <PwaRegister />
        <Suspense fallback={null}><AutoCloseMenus /></Suspense>
      </body>
    </html>
  );
}
