import Link from "next/link";
import { languageNames } from "@/lib/languages";
import { AGE_LABEL } from "@/lib/age";
import type { AgeRating } from "@prisma/client";

export type CardBook = {
  code: string;
  title: string;
  coverUrl: string | null;
  language: string;
  genres: string[];
  ageRating?: AgeRating;
  penName: { name: string; slug: string } | null;
};

/** Generated cover for books without artwork: title set on an ink background. */
export function TypeCover({ title, author }: { title: string; author?: string }) {
  return (
    <div className="relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-br from-stone-900 via-stone-800 to-stone-950 p-4 text-left">
      <div aria-hidden className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-gold-400/15 blur-2xl" />
      <div aria-hidden className="h-px w-10 bg-gold-400" />
      <p className="font-display text-lg font-semibold leading-tight text-stone-50 break-words hyphens-auto">{title}</p>
      {author ? <p className="text-[11px] uppercase tracking-[0.18em] text-gold-300">{author}</p> : <span />}
    </div>
  );
}

export async function BookCard({ book, size = "md" }: { book: CardBook; size?: "md" | "lg" }) {
  const LANGUAGES = await languageNames();
  const width = size === "lg" ? "w-44 sm:w-48" : "w-36 sm:w-40";
  return (
    <Link href={`/books/${book.code}`} className={`group block shrink-0 ${width}`}>
      <div className="shadow-book relative aspect-[2/3] overflow-hidden rounded-lg bg-stone-200 ring-1 ring-black/5 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-xl dark:bg-stone-800">
        {book.coverUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.coverUrl} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <TypeCover title={book.title} author={book.penName?.name} />
        )}
        <div className="absolute left-2 top-2 flex gap-1">
          <span className="rounded-full bg-stone-950/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">{LANGUAGES[book.language] ?? book.language}</span>
          {book.ageRating && book.ageRating !== "ALL" && <span className="rounded-full bg-gold-400/95 px-2 py-0.5 text-[10px] font-bold text-stone-950">{AGE_LABEL[book.ageRating]}</span>}
        </div>
      </div>
      <p className="mt-3 line-clamp-2 font-display text-[15px] font-semibold leading-snug text-stone-900 group-hover:text-gold-700 dark:text-stone-50 dark:group-hover:text-gold-300">{book.title}</p>
      {book.penName && <p className="mt-0.5 truncate text-xs text-stone-500">{book.penName.name}</p>}
      {book.genres[0] && <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-gold-700 dark:text-gold-400">{book.genres.slice(0, 2).join(" · ")}</p>}
    </Link>
  );
}

export function SectionHeading({ title, subtitle, href, linkLabel = "See all" }: { title: string; subtitle?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-tight sm:text-[1.7rem]">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {href && <Link href={href} className="shrink-0 text-sm font-semibold text-gold-700 hover:text-gold-600 dark:text-gold-400">{linkLabel} →</Link>}
    </div>
  );
}

export function BookRow({ title, subtitle, books, href }: { title: string; subtitle?: string; books: CardBook[]; href?: string }) {
  if (books.length === 0) return null;
  return (
    <section className="py-8">
      <SectionHeading title={title} subtitle={subtitle} href={href} />
      <div className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto px-4 pb-4 pt-1 sm:mx-0 sm:px-0">
        {books.map((b) => <BookCard key={b.code} book={b} />)}
      </div>
    </section>
  );
}

export function BookGrid({ books }: { books: CardBook[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {books.map((b) => <div key={b.code} className="flex justify-center"><BookCard book={b} /></div>)}
    </div>
  );
}
