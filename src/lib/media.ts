import type { MediaKind } from "@prisma/client";
import { db } from "./db";
import { DomainError } from "./errors";

type Manager = { role: string; editorProfile: { id: string } | null };

async function managedBook(actor: Manager, bookId: string) {
  const book = await db.book.findUnique({ where: { id: bookId } });
  if (!book) throw new DomainError("NOT_FOUND", "Book not found");
  if (actor.role !== "ADMIN" && book.editorId !== actor.editorProfile?.id) throw new DomainError("FORBIDDEN", "Not your book");
  return book;
}

const AGE_RATINGS = ["ALL", "TEEN_13", "MATURE_16", "ADULT_18"] as const;

/** Editors correct a book's public details (title, synopsis, genres, age rating, language). */
export async function updateBookDetails(
  actor: Manager,
  bookId: string,
  d: { title: string; synopsis: string; genres: string[]; ageRating: string; language: string },
  allowed: { genres: readonly string[]; languages: readonly string[] },
) {
  await managedBook(actor, bookId);
  const title = d.title.trim();
  const synopsis = d.synopsis.trim();
  if (!title || title.length > 150) throw new DomainError("INVALID", "Title must be 1–150 characters");
  if (synopsis.length < 20 || synopsis.length > 3000) throw new DomainError("INVALID", "Synopsis must be 20–3000 characters");
  const { MAX_GENRES_PER_BOOK } = await import("./genres");
  if (d.genres.length < 1 || d.genres.length > MAX_GENRES_PER_BOOK || d.genres.some((g) => !allowed.genres.includes(g))) throw new DomainError("INVALID", `Pick 1–${MAX_GENRES_PER_BOOK} genres`);
  if (!AGE_RATINGS.includes(d.ageRating as (typeof AGE_RATINGS)[number])) throw new DomainError("INVALID", "Choose an age rating");
  if (!allowed.languages.includes(d.language)) throw new DomainError("INVALID", "Choose a language");
  return db.book.update({ where: { id: bookId }, data: { title, synopsis, genres: d.genres, ageRating: d.ageRating as (typeof AGE_RATINGS)[number], language: d.language } });
}

export function validMediaUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}

/** The URL to stream from, or null when it points somewhere the server must not fetch (local or private network). */
export function safeRemoteMediaUrl(url: string): string | null {
  if (!validMediaUrl(url)) return null;
  const host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")) return null;
  // IP literals: refuse private, loopback and link-local ranges.
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const [a, b] = host.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return null;
  }
  if (host.includes(":")) return null; // IPv6 literals: not needed for media hosting
  return url;
}

function priceOrNull(v: number | null | undefined): number | null {
  if (v == null) return null;
  if (!Number.isInteger(v) || v < 0) throw new DomainError("INVALID", "Invalid price");
  return v;
}

export async function addMedia(actor: Manager, bookId: string, kind: MediaKind, title: string, url: string, priceCents: number | null = null) {
  await managedBook(actor, bookId);
  if (!safeRemoteMediaUrl(url)) throw new DomainError("INVALID", "Media links must be public https:// URLs");
  if (!title.trim()) throw new DomainError("INVALID", "Give the track a title");
  const last = await db.mediaItem.aggregate({ where: { bookId, kind }, _max: { number: true } });
  return db.mediaItem.create({ data: { bookId, kind, title: title.trim().slice(0, 150), url, priceCents: priceOrNull(priceCents), number: (last._max.number ?? 0) + 1 } });
}

/** Set (or clear) the price of a single episode/track. null = only sold with the whole package. */
export async function setMediaItemPrice(actor: Manager, mediaId: string, priceCents: number | null) {
  const item = await db.mediaItem.findUnique({ where: { id: mediaId } });
  if (!item) throw new DomainError("NOT_FOUND", "Not found");
  await managedBook(actor, item.bookId);
  return db.mediaItem.update({ where: { id: mediaId }, data: { priceCents: priceOrNull(priceCents) } });
}

export async function removeMedia(actor: Manager, mediaId: string) {
  const item = await db.mediaItem.findUnique({ where: { id: mediaId } });
  if (!item) throw new DomainError("NOT_FOUND", "Not found");
  await managedBook(actor, item.bookId);
  await db.mediaItem.delete({ where: { id: mediaId } });
}

export async function setMediaPricing(
  actor: Manager,
  bookId: string,
  p: { audioPriceCents: number | null; videoPriceCents: number | null; videoDiscountPercentForOwners: number; authorMediaDiscountPercent?: number },
) {
  await managedBook(actor, bookId);
  for (const v of [p.audioPriceCents, p.videoPriceCents]) priceOrNull(v);
  for (const d of [p.videoDiscountPercentForOwners, p.authorMediaDiscountPercent ?? 0]) {
    if (!Number.isInteger(d) || d < 0 || d > 100) throw new DomainError("INVALID", "Discount must be 0–100%");
  }
  return db.book.update({ where: { id: bookId }, data: p });
}

/** Link two books as language editions of the same story. */
export async function linkEdition(actor: Manager, bookId: string, otherCode: string) {
  const book = await managedBook(actor, bookId);
  const other = await db.book.findUnique({ where: { code: otherCode.trim().toUpperCase() } });
  if (!other || other.id === book.id) throw new DomainError("NOT_FOUND", "No other book with that code");
  if (other.language === book.language) throw new DomainError("INVALID", "Editions must be in different languages");
  const group = book.editionGroup ?? other.editionGroup ?? book.id;
  await db.book.updateMany({ where: { OR: [{ id: { in: [book.id, other.id] } }, ...(other.editionGroup ? [{ editionGroup: other.editionGroup }] : [])] }, data: { editionGroup: group } });
}

export async function unlinkEdition(actor: Manager, bookId: string) {
  await managedBook(actor, bookId);
  await db.book.update({ where: { id: bookId }, data: { editionGroup: null } });
}
