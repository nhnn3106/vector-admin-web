import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

import StoreProvider from "@/store/StoreProvider";
import GoogleAuthProviderWrapper from "./GoogleAuthProviderWrapper";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Vector Admin Web | High-Performance Dashboard",
  description: "Next-generation admin panel built with Next.js and React.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable}`}>
      <body suppressHydrationWarning>
        <StoreProvider>
          <GoogleAuthProviderWrapper>
            {children}
          </GoogleAuthProviderWrapper>
        </StoreProvider>
      </body>
    </html>
  );
}
