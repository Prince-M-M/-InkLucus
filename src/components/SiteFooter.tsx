import Link from "next/link";
import { Logo } from "./Logo";
import { GENRES } from "@/lib/catalog";

export function SiteFooter() {
  const col = "space-y-2.5 text-sm";
  const head = "mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-gold-400";
  const a = "text-stone-300 transition hover:text-white";
  return (
    <footer className="mt-20 bg-stone-950 text-stone-300 dark:border-t dark:border-stone-800">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <span className="text-white"><Logo onDark /></span>
          <p className="mt-4 text-sm leading-relaxed text-stone-400">
            Stories from Zimbabwe, Africa and beyond, in English, Shona and Ndebele. Read online or offline, listen, and support the authors who write them.
          </p>
          <p className="mt-4 text-xs text-stone-500">Pay with EcoCash, OneMoney or card.</p>
        </div>
        <div>
          <h2 className={head}>Explore</h2>
          <ul className={col}>
            <li><Link className={a} href="/browse">All books</Link></li>
            <li><Link className={a} href="/new">New releases</Link></li>
            {GENRES.slice(0, 4).map((g) => <li key={g}><Link className={a} href={`/browse?genre=${encodeURIComponent(g)}`}>{g}</Link></li>)}
          </ul>
        </div>
        <div>
          <h2 className={head}>Writers</h2>
          <ul className={col}>
            <li><Link className={a} href="/become-an-author">Become an author</Link></li>
            <li><Link className={a} href="/author">Author studio</Link></li>
            <li><Link className={a} href="/browse?language=sn">Shona books</Link></li>
          </ul>
        </div>
        <div>
          <h2 className={head}>InkLucus</h2>
          <ul className={col}>
            <li><Link className={a} href="/terms">Terms of use</Link></li>
            <li><Link className={a} href="/privacy">Privacy policy</Link></li>
            <li><Link className={a} href="/dashboard?tab=wallet">Wallet & gift cards</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-xs text-stone-500 sm:px-6">
          <span>© {new Date().getFullYear()} InkLucus. All rights reserved.</span>
          <span>English · ChiShona · isiNdebele</span>
        </div>
      </div>
    </footer>
  );
}
