// Small presentational helpers (server-safe: no hooks).
import type { ReactNode } from "react";
import { formatCents } from "@/lib/money";

export function Money({ cents, colored = false }: { cents: number; colored?: boolean }) {
  const color = colored ? (cents < 0 ? "text-red-700" : cents > 0 ? "text-emerald-700" : "") : "";
  return <span className={`tabular-nums ${color}`}>{formatCents(cents)}</span>;
}

export function Loading({ label = "Loading..." }: { label?: string }) {
  return <p className="animate-pulse text-sm text-slate-500">{label}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md bg-slate-100 p-3 text-sm text-slate-600">{children}</p>;
}

export function Badge({
  children,
  tone = "slate",
}: {
  children: ReactNode;
  tone?: "slate" | "green" | "red" | "amber";
}) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-100 text-emerald-800",
    red: "bg-red-100 text-red-800",
    amber: "bg-amber-100 text-amber-800",
  };
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Section({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="card mb-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function options<T extends string>(values: readonly T[], labels: Record<T, string>) {
  return values.map((value) => ({ value, label: labels[value] }));
}
