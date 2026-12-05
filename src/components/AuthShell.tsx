import Link from "next/link";
import { Logo } from "./Logo";

/** Two-column layout for log in / sign up / password pages. */
export function AuthShell({ title, subtitle, children, aside }: { title: string; subtitle?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-soft md:grid-cols-2 dark:border-stone-800">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-stone-950 p-10 text-white md:flex">
        <div aria-hidden className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-gold-500/20 blur-3xl" />
        <Link href="/" className="relative"><Logo onDark /></Link>
        <div className="relative">
          {aside ?? (
            <>
              <p className="font-display text-3xl leading-snug">“A reader lives a thousand lives before he dies.”</p>
              <p className="mt-3 text-sm text-stone-400">George R. R. Martin</p>
            </>
          )}
        </div>
        <p className="relative text-xs text-stone-500">English · ChiShona · isiNdebele</p>
      </div>
      <div className="p-8 sm:p-10">
        <h1 className="font-display text-3xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-stone-500">{subtitle}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}
