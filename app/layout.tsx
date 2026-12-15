import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { DM_Sans, Manrope } from "next/font/google";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "RehabPro | Rehabilitation Centre Platform",
  description:
    "Bring client care, therapy schedules, progress plans, and centre operations together with RehabPro.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en" suppressHydrationWarning
      className={`${dmSans.variable} ${manrope.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
