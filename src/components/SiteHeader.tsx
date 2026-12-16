import Link from "next/link";
import type { Role } from "@prisma/client";
import { Logo } from "./Logo";
import { LogoutButton } from "./LogoutButton";

type User = { displayName: string; role: Role } | null;

const nav = [
  ["/browse", "Browse"],
  ["/new", "New releases"],
  ["/browse?genre=Poetry", "Poetry"],
  ["/become-an-author", "Write with us"],
] as const;

function roleLinks(role: Role): [string, string][] {
  const links: [string, string][] = [["/dashboard", "My dashboard"]];
  if (role === "AUTHOR") links.push(["/author", "Author studio"]);
  if (role === "EDITOR" || role === "ADMIN") links.push(["/editor", "Editor desk"]);
  if (role === "ADMIN") links.push(["/admin", "Admin"]);
  if (role === "MODERATOR") links.push(["/admin", "Moderation"]);
  if (role === "ACCOUNTING" || role === "ADMIN") links.push(["/accounting", "Accounting"]);
  links.push(["/settings", "Settings"]);
  return links;
}

export function SiteHeader({ user }: { user: User }) {
  const initials = user?.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-stone-50/85 backdrop-blur-md supports-[backdrop-filter]:bg-stone-50/70 dark:border-stone-800 dark:bg-stone-950/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" aria-label="InkLucus home"><Logo /></Link>
        <nav className="hidden items-center gap-1 text-sm font-medium lg:flex" aria-label="Main">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} className="rounded-md px-3 py-2 text-stone-600 transition hover:bg-stone-100 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-white">{label}</Link>
          ))}
        </nav>
        <form action="/browse" className="ml-auto hidden max-w-xs flex-1 md:block" role="search">
          <label className="relative block">
            <span className="sr-only">Search books</span>
            <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"><path fill="currentColor" d="M8.5 3a5.5 5.5 0 0 1 4.38 8.82l3.65 3.65-1.06 1.06-3.65-3.65A5.5 5.5 0 1 1 8.5 3Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" /></svg>
            <input name="q" placeholder="Search books & authors" className="w-full rounded-full border border-stone-200 bg-surface py-2 pl-9 pr-4 text-sm shadow-sm placeholder:text-stone-400 focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-500/15 dark:border-stone-700" />
          </label>
        </form>
        <div className="ml-auto flex items-center gap-2 md:ml-0">
          {user ? (
            <details data-autoclose className="group relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-stone-200 bg-surface py-1 pl-1 pr-3 text-sm shadow-sm transition hover:border-stone-300 dark:border-stone-700 [&::-webkit-details-marker]:hidden" aria-label="Account menu">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-stone-900 text-xs font-semibold text-gold-300 dark:bg-gold-400 dark:text-stone-950">{initials}</span>
                <span className="hidden max-w-[10rem] truncate font-medium sm:inline">{user.displayName}</span>
                <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4 text-stone-400 transition group-open:rotate-180"><path fill="currentColor" d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" /></svg>
              </summary>
              <div className="shadow-book absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-stone-200 bg-surface py-2 text-sm dark:border-stone-700">
                <p className="px-4 pb-2 pt-1 text-xs uppercase tracking-wider text-stone-500">{user.role.toLowerCase()} account</p>
                {roleLinks(user.role).map(([href, label]) => (
                  <Link key={href} href={href} className="block px-4 py-2 hover:bg-stone-50 dark:hover:bg-stone-800">{label}</Link>
                ))}
                <div className="mt-1 border-t border-stone-200 px-4 pt-2 dark:border-stone-700"><LogoutButton /></div>
              </div>
            </details>
          ) : (
            <>
              <Link href="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-stone-700 hover:text-stone-900 dark:text-stone-200">Log in</Link>
              <Link href="/register" className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-stone-800 dark:bg-gold-400 dark:text-stone-950">Sign up</Link>
            </>
          )}
          <details data-autoclose className="relative lg:hidden">
            <summary className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 [&::-webkit-details-marker]:hidden" aria-label="Menu">
              <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5"><path fill="currentColor" d="M3 5h14v1.5H3V5Zm0 4.25h14v1.5H3v-1.5ZM3 13.5h14V15H3v-1.5Z" /></svg>
            </summary>
            <div className="shadow-book absolute right-0 mt-2 w-64 rounded-xl border border-stone-200 bg-surface p-3 dark:border-stone-700">
              <form action="/browse" role="search" className="mb-2">
                <input name="q" placeholder="Search books & authors" aria-label="Search books" className="w-full rounded-lg border border-stone-200 bg-transparent px-3 py-2 text-sm dark:border-stone-700" />
              </form>
              {nav.map(([href, label]) => (
                <Link key={href} href={href} className="block rounded-lg px-3 py-2 text-sm hover:bg-stone-50 dark:hover:bg-stone-800">{label}</Link>
              ))}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}
