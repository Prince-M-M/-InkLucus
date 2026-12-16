import { cache } from "react";
import { db } from "./db";
import { DomainError } from "./errors";
import { requireModerator } from "./moderation";

export const MAX_GENRES_PER_BOOK = 5;

/** All genres in display order (admins manage the list). Cached per request. */
export const listGenres = cache(async (): Promise<string[]> => {
  const rows = await db.genre.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { name: true } });
  return rows.map((r) => r.name);
});

export async function addGenre(actorId: string, name: string) {
  await requireModerator(actorId);
  const clean = name.trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 40) throw new DomainError("INVALID", "Genre names are 2–40 characters");
  if (await db.genre.findFirst({ where: { name: { equals: clean, mode: "insensitive" } } })) throw new DomainError("CONFLICT", "That genre already exists");
  const last = await db.genre.aggregate({ _max: { position: true } });
  return db.genre.create({ data: { name: clean, position: (last._max.position ?? 0) + 1 } });
}

/** Removing a genre takes it out of the menus and from books that use it. */
export async function removeGenre(actorId: string, id: string) {
  await requireModerator(actorId);
  const g = await db.genre.findUnique({ where: { id } });
  if (!g) throw new DomainError("NOT_FOUND", "Genre not found");
  const books = await db.book.findMany({ where: { genres: { has: g.name } }, select: { id: true, genres: true } });
  await db.$transaction([
    ...books.map((b) => db.book.update({ where: { id: b.id }, data: { genres: b.genres.filter((x) => x !== g.name) } })),
    db.genre.delete({ where: { id } }),
  ]);
  return books.length;
}

/** Validates a book's genre choice against the managed list. */
export async function validateGenres(genres: string[]) {
  const all = new Set(await listGenres());
  const unique = [...new Set(genres)];
  if (unique.length < 1 || unique.length > MAX_GENRES_PER_BOOK) throw new DomainError("INVALID", `Pick 1–${MAX_GENRES_PER_BOOK} genres`);
  if (unique.some((g) => !all.has(g))) throw new DomainError("INVALID", "Unknown genre");
  return unique;
}
