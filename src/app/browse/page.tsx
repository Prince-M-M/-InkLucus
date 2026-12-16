import Link from "next/link";
import type { Metadata } from "next";
import { BookGrid } from "@/components/BookCard";
import { SearchBar } from "@/components/SearchBar";
import { PageHeader } from "@/components/ui";
import { searchBooks } from "@/lib/catalog";
import { languageNames } from "@/lib/languages";
import { listGenres } from "@/lib/genres";

export const metadata: Metadata = { title: "Browse books" };

export default async function Browse({ searchParams }: { searchParams: Promise<{ q?: string; genre?: string; language?: string }> }) {
  const LANGUAGES = await languageNames();
  const f = await searchParams;
  const [books, genres] = await Promise.all([searchBooks(f), listGenres()]);
  const chip = (active: boolean) => `rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 transition ${active ? "bg-stone-900 text-white ring-stone-900 dark:bg-gold-400 dark:text-stone-950 dark:ring-gold-400" : "bg-surface text-stone-700 ring-stone-200 hover:ring-stone-400 dark:text-stone-200 dark:ring-stone-700"}`;
  const link = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ ...f, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/browse${p.size ? `?${p}` : ""}`;
  };
  const heading = [f.genre, f.language ? LANGUAGES[f.language] : null].filter(Boolean).join(" · ") || "All books";
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Library" title={heading} subtitle={f.q ? `Results for “${f.q}”` : "Find your next story by genre, language or author."} />
      <SearchBar {...f} genres={genres} />
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Link href={link({ genre: undefined })} className={chip(!f.genre)}>All genres</Link>
          {genres.map((g) => <Link key={g} href={link({ genre: g })} className={chip(f.genre === g)}>{g}</Link>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={link({ language: undefined })} className={chip(!f.language)}>All languages</Link>
          {Object.entries(LANGUAGES).map(([k, v]) => <Link key={k} href={link({ language: k })} className={chip(f.language === k)}>{v}</Link>)}
        </div>
      </div>
      <p className="text-sm text-stone-500">{books.length} {books.length === 1 ? "book" : "books"}</p>
      {books.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 p-12 text-center dark:border-stone-700">
          <p className="font-display text-xl">No books match those filters.</p>
          <Link href="/browse" className="mt-3 inline-block text-sm font-semibold text-gold-700 underline">Clear filters</Link>
        </div>
      ) : <BookGrid books={books} />}
    </div>
  );
}
