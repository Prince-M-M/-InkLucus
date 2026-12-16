import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { NEW_BOOK_WINDOW_DAYS } from "./submissions";

export const bookCardSelect = {
  id: true, code: true, title: true, coverUrl: true, language: true, genres: true, ageRating: true,
  penName: { select: { name: true, slug: true } },
} satisfies Prisma.BookSelect;

/** Starting languages (seeded into the database; admins manage the live list in Admin → Languages). */
export const LANGUAGES: Record<string, string> = { en: "English", sn: "Shona", nd: "Ndebele" };
/** Default genres (seeded into the database; admins manage the live list in Admin → Genres). */
export const GENRES = ["Fantasy", "Romance", "Thriller", "Mystery", "Drama", "Poetry", "Action", "Sci-Fi", "Horror"];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Admin-approved homepage list, shuffled so visitors see variety. */
export async function homepageList(list: "EDITORS_PICKS" | "POPULAR" | "BEST_SELLING" | "FEATURED_LANGUAGE" | "SPLASH", language?: string) {
  const now = new Date();
  const slots = await db.homepageSlot.findMany({
    where: { list, status: "APPROVED", startsAt: { lte: now }, endsAt: { gt: now }, book: { status: "ON_SALE" }, ...(language ? { language } : {}) },
    select: { book: { select: bookCardSelect } },
  });
  return shuffle(slots.map((s) => s.book));
}

export function newBooks(take = 12) {
  const since = new Date(Date.now() - NEW_BOOK_WINDOW_DAYS * 86_400_000);
  return db.book.findMany({ where: { status: "ON_SALE", publishedAt: { gte: since } }, orderBy: { publishedAt: "desc" }, take, select: bookCardSelect });
}

export function searchBooks(f: { q?: string; genre?: string; language?: string }) {
  return db.book.findMany({
    where: {
      status: "ON_SALE",
      ...(f.language ? { language: f.language } : {}),
      ...(f.genre ? { genres: { has: f.genre } } : {}),
      ...(f.q
        ? { OR: [{ title: { contains: f.q, mode: "insensitive" } }, { penName: { name: { contains: f.q, mode: "insensitive" } } }] }
        : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: 60,
    select: bookCardSelect,
  });
}

/** Most-read on-sale books (by number of readers). Used when no curated list is approved. */
export async function popularBooks(take = 12) {
  const rows = await db.readingProgress.groupBy({ by: ["bookId"], where: { book: { status: "ON_SALE" } }, _count: { _all: true }, orderBy: { _count: { bookId: "desc" } }, take });
  const books = await db.book.findMany({ where: { id: { in: rows.map((r) => r.bookId) } }, select: bookCardSelect });
  return rows.flatMap((r) => books.filter((b) => b.id === r.bookId));
}

/** Best-selling on-sale books (by copies sold in the last 90 days). */
export async function bestSellingBooks(take = 12) {
  const since = new Date(Date.now() - 90 * 86_400_000);
  const rows = await db.purchase.groupBy({ by: ["bookId"], where: { createdAt: { gte: since }, book: { status: "ON_SALE" } }, _count: { _all: true }, orderBy: { _count: { bookId: "desc" } }, take });
  const books = await db.book.findMany({ where: { id: { in: rows.map((r) => r.bookId) } }, select: bookCardSelect });
  return rows.flatMap((r) => books.filter((b) => b.id === r.bookId));
}

/** Featured books for one language: admin-approved picks first, otherwise the newest in that language. */
export async function featuredInLanguage(language: string, take = 12) {
  const curated = await homepageList("FEATURED_LANGUAGE", language);
  if (curated.length) return curated;
  return db.book.findMany({ where: { status: "ON_SALE", language }, orderBy: { publishedAt: "desc" }, take, select: bookCardSelect });
}

/** Languages that have at least one on-sale book, in the admin's order. */
export async function activeLanguages() {
  const rows = await db.book.groupBy({ by: ["language"], where: { status: "ON_SALE" }, _count: { _all: true } });
  const present = new Map(rows.map((r) => [r.language, r._count._all]));
  const { listLanguages } = await import("./languages");
  return (await listLanguages()).filter((l) => present.has(l.code)).map((l) => ({ code: l.code, name: l.name, count: present.get(l.code)! }));
}

/** Book counts per genre, for the genre tiles. */
export async function genreCounts() {
  const books = await db.book.findMany({ where: { status: "ON_SALE" }, select: { genres: true } });
  const m = new Map<string, number>();
  for (const b of books) for (const g of b.genres) m.set(g, (m.get(g) ?? 0) + 1);
  const { listGenres } = await import("./genres");
  return (await listGenres()).map((g) => ({ genre: g, count: m.get(g) ?? 0 }));
}

/** Rating summaries for a set of books. */
export async function ratingsFor(bookIds: string[]) {
  const rows = await db.review.groupBy({ by: ["bookId"], where: { bookId: { in: bookIds } }, _avg: { rating: true }, _count: { _all: true } });
  return new Map(rows.map((r) => [r.bookId, { avg: r._avg.rating ?? 0, count: r._count._all }]));
}
