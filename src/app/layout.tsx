import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";

/* Display serif — editorial headlines. */
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
});

/* UI grotesque — body copy and controls. */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Cadence — a calmer way to keep your day",
  description:
    "Cadence is a small, beautiful to-do list with real accounts: bcrypt-hashed passwords, JWT sessions, and tasks persisted in PostgreSQL.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${fraunces.variable}`}>
      <body className="grain bg-paper font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
