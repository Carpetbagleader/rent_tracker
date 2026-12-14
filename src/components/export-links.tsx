import { formatMonthKey, type MonthKey } from "@/lib/dates";

/** "Download as Excel" for a month and for its whole year (all properties, or one). */
export function ExportLinks({ month, propertyId }: { month: MonthKey; propertyId?: string }) {
  const scope = propertyId ? `&property=${encodeURIComponent(propertyId)}` : "";
  const year = month.slice(0, 4);
  const cls = "btn-secondary !px-2 !py-1 !text-xs";
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <span>Download Excel:</span>
      <a className={cls} href={`/export?month=${month}${scope}`} download>
        {formatMonthKey(month)}
      </a>
      <a className={cls} href={`/export?year=${year}${scope}`} download>
        All of {year}
      </a>
    </div>
  );
}
