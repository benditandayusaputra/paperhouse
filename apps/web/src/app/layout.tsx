import type { Metadata } from "next";
import { Google_Sans, Google_Sans_Code } from "next/font/google";
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { localeCookie, parseLocale } from "@/i18n/locale";
import { RouteProgress } from "@/components/layout/route-progress";
import { themeScript } from "@/lib/theme-script";
import { Providers } from "./providers";
import "@/styles/globals.css";

const googleSans = Google_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-google-sans",
  display: "swap",
});

const googleSansCode = Google_Sans_Code({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-google-sans-code",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PaperHouse",
  description: "Find research roles and prove every contribution.",
};

async function LocalizedProviders({ children }: { children: ReactNode }) {
  const locale = parseLocale((await cookies()).get(localeCookie)?.value);
  return <Providers locale={locale}>{children}</Providers>;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      data-scroll-behavior="smooth"
      className={`${googleSans.variable} ${googleSansCode.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <Suspense>
          <RouteProgress />
        </Suspense>
        <Suspense>
          <LocalizedProviders>{children}</LocalizedProviders>
        </Suspense>
      </body>
    </html>
  );
}
