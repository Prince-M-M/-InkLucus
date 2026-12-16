import type { BookStatus } from "@prisma/client";

export const inputCls =
  "w-full rounded-lg border border-stone-300 bg-surface px-3.5 py-2.5 text-[15px] shadow-sm transition placeholder:text-stone-400 focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-500/15 disabled:opacity-60 dark:border-stone-700";
export const btnCls =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-stone-800 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gold-400 dark:text-stone-950 dark:hover:bg-gold-300";
export const btnOutlineCls =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-surface px-5 py-2.5 text-sm font-semibold text-stone-800 shadow-sm transition hover:border-stone-400 hover:bg-stone-50 active:translate-y-px dark:border-stone-700 dark:text-stone-100 dark:hover:bg-stone-800";
export const btnGoldCls =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-gold-500 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-sm transition hover:bg-gold-400 active:translate-y-px";

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium text-stone-700 dark:text-stone-200">{label}</span>
      {children}
      {hint && <span className="text-xs text-stone-500">{hint}</span>}
    </label>
  );
}

const STATUS_STYLE: Record<BookStatus, string> = {
  IN_POOL: "bg-sky-50 text-sky-800 ring-sky-600/20",
  UNDER_REVIEW: "bg-amber-50 text-amber-800 ring-amber-600/20",
  ACCEPTED: "bg-violet-50 text-violet-800 ring-violet-600/20",
  REJECTED: "bg-red-50 text-red-800 ring-red-600/20",
  ON_SALE: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
  UNLISTED: "bg-stone-100 text-stone-700 ring-stone-500/20",
  DELETED: "bg-red-50 text-red-800 ring-red-600/20",
};
const STATUS_LABEL: Record<BookStatus, string> = {
  IN_POOL: "Waiting for an editor",
  UNDER_REVIEW: "Under review",
  ACCEPTED: "Accepted",
  REJECTED: "Not accepted",
  ON_SALE: "On sale",
  UNLISTED: "Unlisted",
  DELETED: "Deleted",
};

export function StatusBadge({ status }: { status: BookStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function Card({ title, children, actions }: { title?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="shadow-soft rounded-xl border border-stone-200/80 bg-surface p-5 sm:p-6 dark:border-stone-800">
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="font-display text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "success" | "warn"; children: React.ReactNode }) {
  const cls = {
    info: "border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-100",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100",
    warn: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
  }[tone];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

/** Page heading used across dashboards. */
export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 border-b border-stone-200 pb-6 dark:border-stone-800">
      <div>
        {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gold-600 dark:text-gold-400">{eyebrow}</p>}
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

/** Small pill, e.g. language or age rating. */
export function Pill({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "gold" | "dark" }) {
  const cls = {
    neutral: "bg-stone-100 text-stone-700 ring-stone-300/60 dark:bg-stone-800 dark:text-stone-200 dark:ring-stone-700",
    gold: "bg-gold-50 text-gold-700 ring-gold-300/60 dark:bg-gold-500/10 dark:text-gold-300 dark:ring-gold-500/30",
    dark: "bg-stone-900/85 text-white ring-white/10 backdrop-blur",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${cls}`}>{children}</span>;
}

export const ACCOUNT_STATUS_STYLE = { ACTIVE: "text-emerald-700 dark:text-emerald-400", RESTRICTED: "text-amber-700 dark:text-amber-400", RESTRICTED_2: "text-orange-700 dark:text-orange-400", BLOCKED: "text-red-700 dark:text-red-400" } as const;
