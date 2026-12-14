// Small presentational helpers (server-safe: no hooks).
import type { ReactNode } from "react";
import { formatCents } from "@/lib/money";
import type { BadgeTone } from "@/lib/rent-badge";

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

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: BadgeTone }) {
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
  id,
}: {
  title: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  /** Anchor for in-page jump links. */
  id?: string;
}) {
  return (
    <section id={id} className="card mb-6 scroll-mt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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

/** Small uppercase label that starts a part of a card. */
export function SubHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
      {children}
    </h3>
  );
}

/** A collapsed form: tap the summary to open it. Native <details>, so no extra JavaScript. */
export function Drawer({
  label,
  children,
  primary = false,
  className = "mt-2",
}: {
  label: string;
  children: ReactNode;
  primary?: boolean;
  className?: string;
}) {
  return (
    <details className={className}>
      <summary
        className={`${primary ? "btn" : "btn-secondary !px-2 !py-1 !text-xs"} inline-block cursor-pointer list-none select-none`}
      >
        {label}
      </summary>
      <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">{children}</div>
    </details>
  );
}

/** A small fact: grey label above, value below. */
export function Fact({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}
