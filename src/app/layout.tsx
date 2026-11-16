import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { I18nProvider } from "@/components/i18n/I18nProvider";
import { defaultLocale } from "@/i18n/config";
import vi from "../../messages/vi.json";
import "./globals.css";

import StoreProvider from "@/store/StoreProvider";
import { MotionProvider } from "@/components/motion/MotionProvider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Static: ngôn ngữ chọn ở client (src/i18n/runtime.ts), I18nProvider đổi lại tiêu đề và lang.
export const metadata: Metadata = {
  title: vi.common.meta.title,
  description: vi.common.meta.description,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang={defaultLocale} suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable}`}>
      <body suppressHydrationWarning>
        <I18nProvider>
          <StoreProvider>
            <MotionProvider>{children}</MotionProvider>
          </StoreProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
