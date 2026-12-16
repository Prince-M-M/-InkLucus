import { cache } from "react";
import { db } from "./db";
import { DomainError } from "./errors";
import { requireModerator } from "./moderation";

export type LanguageOption = { code: string; name: string };

/** All book languages in display order (admins manage the list in Admin → Languages). Cached per request. */
export const listLanguages = cache(async (): Promise<LanguageOption[]> => {
  return db.language.findMany({ orderBy: [{ position: "asc" }, { name: "asc" }], select: { code: true, name: true } });
});

/** code → name, for labels. */
export const languageNames = cache(async (): Promise<Record<string, string>> => {
  return Object.fromEntries((await listLanguages()).map((l) => [l.code, l.name]));
});

export async function languageCodes(): Promise<string[]> {
  return (await listLanguages()).map((l) => l.code);
}

/** Adds a language. Codes are ISO 639-1/639-3 letters (e.g. "zu" for Zulu, "ven" for Venda). */
export async function addLanguage(actorId: string, code: string, name: string) {
  await requireModerator(actorId);
  const c = code.trim().toLowerCase();
  const n = name.trim().replace(/\s+/g, " ");
  if (!/^[a-z]{2,3}$/.test(c)) throw new DomainError("INVALID", "Use the 2- or 3-letter language code, e.g. zu for Zulu");
  if (n.length < 2 || n.length > 40) throw new DomainError("INVALID", "Language names are 2–40 characters");
  if (await db.language.findUnique({ where: { code: c } })) throw new DomainError("CONFLICT", "That language code already exists");
  if (await db.language.findFirst({ where: { name: { equals: n, mode: "insensitive" } } })) throw new DomainError("CONFLICT", "A language with that name already exists");
  const last = await db.language.aggregate({ _max: { position: true } });
  return db.language.create({ data: { code: c, name: n, position: (last._max.position ?? 0) + 1 } });
}

/** Renames a language (e.g. "Zulu" → "isiZulu"). The code on books stays the same. */
export async function renameLanguage(actorId: string, id: string, name: string) {
  await requireModerator(actorId);
  const n = name.trim().replace(/\s+/g, " ");
  if (n.length < 2 || n.length > 40) throw new DomainError("INVALID", "Language names are 2–40 characters");
  return db.language.update({ where: { id }, data: { name: n } });
}

/** A language can only be removed while no book uses it. */
export async function removeLanguage(actorId: string, id: string) {
  await requireModerator(actorId);
  const lang = await db.language.findUnique({ where: { id } });
  if (!lang) throw new DomainError("NOT_FOUND", "Language not found");
  const books = await db.book.count({ where: { language: lang.code, status: { not: "DELETED" } } });
  if (books > 0) throw new DomainError("IN_USE", `${books} book${books === 1 ? " uses" : "s use"} ${lang.name}. Change their language first`);
  const editors = await db.editorProfile.findMany({ where: { languages: { has: lang.code } }, select: { id: true, languages: true } });
  await db.$transaction([
    ...editors.map((e) => db.editorProfile.update({ where: { id: e.id }, data: { languages: e.languages.filter((x) => x !== lang.code) } })),
    db.language.delete({ where: { id } }),
  ]);
}
