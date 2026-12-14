import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { signOut } from "@/app/auth/actions";
import { getAccess } from "@/lib/data/portfolio";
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
            <Suspense fallback={null}>
              <AccountMenu />
            </Suspense>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}

/** Signed-in email, role, the owner-only Members link, and Sign out. */
async function AccountMenu() {
  const access = await getAccess();
  if (access === "signed_out") return null;
  return (
    <div className="ml-auto flex items-center gap-3 text-sm">
      {access !== "no_access" && access.role === "owner" && (
        <Link href="/members" className="text-slate-600 hover:text-slate-900">
          Members
        </Link>
      )}
      {access !== "no_access" && (
        <span className="text-xs text-slate-500">
          {access.email} ({access.role})
        </span>
      )}
      <form action={signOut}>
        <button type="submit" className="text-slate-600 underline hover:text-slate-900">
          Sign out
        </button>
      </form>
    </div>
  );
}
