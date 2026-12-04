/** InkLucus mark: an ink nib casting light. */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <rect width="40" height="40" rx="10" className="fill-stone-900 dark:fill-stone-100" />
      <path d="M20 7c4.6 5.2 7.4 10.1 7.4 14.6 0 4.3-3.3 7.6-7.4 7.6s-7.4-3.3-7.4-7.6C12.6 17.1 15.4 12.2 20 7Z" className="fill-gold-400" />
      <path d="M20 13.5v9.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-stone-900 dark:text-stone-100" />
      <circle cx="20" cy="23.6" r="1.7" className="fill-stone-900 dark:fill-stone-100" />
      <path d="M13 33h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="text-gold-400" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">
        Ink<span className="text-gold-600 dark:text-gold-400">Lucus</span>
      </span>
    </span>
  );
}
