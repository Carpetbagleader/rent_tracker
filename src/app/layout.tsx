import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rental Tracker",
  description: "Track rent, mortgages, expenses and vacancies for the family's rental houses.",
};

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/properties", label: "Properties" },
  { href: "/units", label: "Units" },
  { href: "/leases", label: "Leases" },
  { href: "/rent", label: "Rent" },
  { href: "/mortgages", label: "Mortgages" },
  { href: "/expenses", label: "Expenses" },
  { href: "/rates", label: "Prime rate" },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-CA" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
            <Link href="/" className="mr-4 text-lg font-semibold text-emerald-700">
              Rental Tracker
            </Link>
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-sm text-slate-600 hover:text-slate-900"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
