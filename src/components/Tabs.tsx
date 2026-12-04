import Link from "next/link";

export function Tabs({ base, tabs, active, counts = {} }: { base: string; tabs: readonly (readonly [string, string])[]; active: string; counts?: Record<string, number | undefined> }) {
  return (
    <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-stone-200 px-4 sm:mx-0 sm:px-0 dark:border-stone-800" aria-label="Sections">
      {tabs.map(([k, label]) => (
        <Link key={k} href={`${base}?tab=${k}`} aria-current={active === k ? "page" : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition ${active === k ? "border-gold-500 font-semibold text-stone-900 dark:text-white" : "border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"}`}>
          {label}
          {counts[k] ? <span className="ml-1.5 rounded-full bg-gold-100 px-1.5 py-0.5 text-[11px] font-semibold text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">{counts[k]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function pickTab<T extends readonly (readonly [string, string])[]>(tabs: T, value: string | undefined): T[number][0] {
  return (tabs.find(([k]) => k === value)?.[0] ?? tabs[0][0]) as T[number][0];
}
