import Link from "next/link";
import { BookCard, BookRow, SectionHeading } from "@/components/BookCard";
import { btnGoldCls } from "@/components/ui";
import { activeLanguages, bestSellingBooks, featuredInLanguage, genreCounts, homepageList, newBooks, popularBooks } from "@/lib/catalog";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { activeEventsFor } from "@/lib/events";

export const dynamic = "force-dynamic"; // curated lists shuffle on every visit

const GENRE_TINT: Record<string, string> = {
  Fantasy: "from-violet-900 to-stone-900", Romance: "from-rose-900 to-stone-900", Thriller: "from-slate-800 to-stone-950",
  Mystery: "from-indigo-950 to-stone-900", Drama: "from-amber-900 to-stone-900", Poetry: "from-emerald-900 to-stone-900",
  Action: "from-orange-900 to-stone-900", "Sci-Fi": "from-cyan-900 to-stone-900", Horror: "from-red-950 to-stone-950",
};

export default async function Home({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  const user = await currentUser();
  const [splash, events, picks, popular, best, fresh, languages, genres, stats] = await Promise.all([
    homepageList("SPLASH"),
    activeEventsFor(user),
    homepageList("EDITORS_PICKS"),
    homepageList("POPULAR"),
    homepageList("BEST_SELLING"),
    newBooks(12),
    activeLanguages(),
    genreCounts(),
    Promise.all([db.book.count({ where: { status: "ON_SALE" } }), db.penName.count({ where: { books: { some: { status: "ON_SALE" } } } })]),
  ]);
  // Curated lists are chosen by admins every two weeks; until then, show what readers are reading.
  const [popularList, bestList] = await Promise.all([popular.length ? popular : popularBooks(), best.length ? best : bestSellingBooks()]);
  const picksList = picks.length ? picks : fresh;
  const activeLang = languages.find((l) => l.code === lang)?.code ?? languages.find((l) => l.code === "sn")?.code ?? languages[0]?.code;
  const featured = activeLang ? await featuredInLanguage(activeLang) : [];
  // The three "splash" books are chosen by admins each period; until then, use the curated lists.
  const hero = [...new Map([...splash, ...picksList, ...fresh, ...popularList].filter((b) => b.coverUrl).map((b) => [b.code, b])).values()].slice(0, 3);

  return (
    <div className="-mt-8 sm:-mt-10">
      {/* Hero */}
      <section className="relative left-1/2 w-screen -translate-x-1/2 overflow-hidden bg-stone-950 px-4 text-white sm:px-6">
        <div aria-hidden className="absolute -left-32 top-0 h-96 w-96 rounded-full bg-gold-500/20 blur-3xl" />
        <div aria-hidden className="absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-[77rem] items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-400">Great stories · Your language</p>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Stories <span className="italic text-gold-300">Without</span> Borders.
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-stone-300">
              Explore captivating novels, poetry and serials in your heart language. Read anywhere, anytime. Start free, read offline, listen on the go.
            </p>
            <form action="/browse" role="search" className="mt-8 flex max-w-lg gap-2 rounded-xl bg-white/10 p-1.5 ring-1 ring-white/15 backdrop-blur">
              <input name="q" aria-label="Search books" placeholder="Search titles or pen names…" className="min-w-0 flex-1 bg-transparent px-3 py-2 text-white placeholder:text-stone-400 focus:outline-none" />
              <button className={btnGoldCls}>Search</button>
            </form>
            <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm text-stone-400">
              <span><b className="font-display text-2xl text-white">{stats[0]}</b> {stats[0] === 1 ? "book" : "books"}</span>
              <span><b className="font-display text-2xl text-white">{stats[1]}</b> {stats[1] === 1 ? "author" : "authors"}</span>
              <Link href="/become-an-author" className="font-semibold text-gold-300 hover:text-gold-200">Publish your book →</Link>
            </div>
          </div>
          {hero.length > 0 && (
            <div className="relative mx-auto hidden h-[26rem] w-full max-w-md sm:block" aria-hidden>
              {hero.map((b, i) => (
                <Link key={b.code} href={`/books/${b.code}`} tabIndex={-1}
                  className={`absolute top-1/2 w-44 -translate-y-1/2 overflow-hidden rounded-lg shadow-2xl ring-1 ring-white/10 transition duration-500 hover:z-20 hover:scale-105 sm:w-52 ${["left-1/2 z-10 -translate-x-1/2", "left-0 rotate-[-8deg] opacity-80", "right-0 rotate-[8deg] opacity-80"][i]}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.coverUrl!} alt="" className="aspect-[2/3] w-full object-cover" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Value props */}
      <section className="grid gap-4 border-b border-stone-200 py-8 sm:grid-cols-2 lg:grid-cols-4 dark:border-stone-800">
        {[
          ["First chapters free", "Try any book before you buy. Buy whole books or affordable sections."],
          ["Read offline", "Save chapters on your phone and read without using data."],
          ["Listen while you work", "Text-to-speech on every chapter, plus narrated audiobooks."],
          ["Pay your way", "EcoCash, OneMoney or card. Gift cards for friends and family."],
        ].map(([t, d]) => (
          <div key={t} className="flex gap-3">
            <span aria-hidden className="mt-1 h-2 w-2 shrink-0 rounded-full bg-gold-500" />
            <div><p className="font-semibold">{t}</p><p className="mt-0.5 text-sm text-stone-500">{d}</p></div>
          </div>
        ))}
      </section>

      {/* Seasonal events (holidays, competitions): only shown while an event is running */}
      {events.map((e) => (
        <section key={e.id} className="my-6 rounded-2xl bg-gradient-to-br from-gold-50 to-stone-100 px-4 ring-1 ring-gold-200 sm:px-6 dark:from-stone-900 dark:to-stone-900 dark:ring-gold-900">
          <BookRow title={e.title} subtitle={e.subtitle ?? `Until ${e.endsAt.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`} books={e.books} />
        </section>
      ))}

      <BookRow title="Editor's Picks" subtitle="Chosen by our editors this fortnight" books={picksList} href="/browse" />

      {/* Featured by language */}
      {languages.length > 0 && (
        <section className="py-8">
          <SectionHeading title={`Featured ${languages.find((l) => l.code === activeLang)?.name ?? ""} Books`} subtitle="Stories in the language you love" href={`/browse?language=${activeLang}`} />
          <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Languages">
            {languages.map((l) => (
              <Link key={l.code} href={`/?lang=${l.code}#languages`} scroll={false} role="tab" aria-selected={l.code === activeLang}
                className={`rounded-full px-4 py-1.5 text-sm font-medium ring-1 transition ${l.code === activeLang ? "bg-stone-900 text-white ring-stone-900 dark:bg-gold-400 dark:text-stone-950 dark:ring-gold-400" : "bg-surface text-stone-700 ring-stone-200 hover:ring-stone-400 dark:text-stone-200 dark:ring-stone-700"}`}>
                {l.name} <span className="opacity-60">{l.count}</span>
              </Link>
            ))}
          </div>
          <div id="languages" className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto px-4 pb-4 pt-1 sm:mx-0 sm:px-0">
            {featured.map((b) => <BookCard key={b.code} book={b} />)}
          </div>
        </section>
      )}

      <BookRow title="Popular" subtitle="What readers are reading right now" books={popularList} />
      <BookRow title="Best Selling" subtitle="Top sellers over the last three months" books={bestList} />
      <BookRow title="New Books" subtitle="Published in the last 40 days" books={fresh} href="/new" />

      {/* Genres */}
      <section className="py-8">
        <SectionHeading title="Browse by genre" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {genres.map(({ genre, count }) => (
            <Link key={genre} href={`/browse?genre=${encodeURIComponent(genre)}`}
              className={`group relative overflow-hidden rounded-xl bg-gradient-to-br ${GENRE_TINT[genre] ?? "from-stone-800 to-stone-950"} p-5 text-white shadow-soft ring-1 ring-black/10 transition hover:-translate-y-0.5`}>
              <p className="font-display text-lg font-semibold">{genre}</p>
              <p className="mt-6 text-xs text-white/70">{count} {count === 1 ? "book" : "books"} <span className="transition group-hover:translate-x-1">→</span></p>
            </Link>
          ))}
        </div>
      </section>

      {/* Writers CTA */}
      <section className="my-10 overflow-hidden rounded-2xl bg-gradient-to-br from-gold-100 via-gold-50 to-stone-100 p-8 ring-1 ring-gold-200 sm:p-12 dark:from-stone-900 dark:via-stone-900 dark:to-stone-800 dark:ring-stone-700">
        <div className="grid items-center gap-8 md:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-700 dark:text-gold-400">For writers</p>
            <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight">Your story deserves readers.</h2>
            <p className="mt-3 max-w-xl text-stone-600 dark:text-stone-300">Submit your manuscript to our editors. Accepted authors publish under their own pen names, see their sales and readers in real time, and earn a share of every sale.</p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Link href="/become-an-author" className="inline-flex items-center rounded-lg bg-stone-900 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-stone-800 dark:bg-gold-400 dark:text-stone-950">Become an author</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
