import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import type { AgeRating } from "@prisma/client";
import { db } from "./db";
import { formatAuthorCode, slugify } from "./codes";
import { countWords } from "./manuscript";

export type BookFile = {
  slug: string;
  title: string;
  penName: string;
  language: string;
  genres: string[];
  ageRating: AgeRating;
  synopsis: string;
  lockChapter: number;
  priceCents: number;
  cover: string | null;
  chapters: { title: string; content: string }[];
};

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Stable book code from the slug, so re-running the import finds the same book. */
export function codeForSlug(slug: string): string {
  const h = createHash("sha256").update(slug).digest();
  return "BK" + Array.from(h.subarray(0, 8), (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export async function loadBookFiles(dir: string): Promise<BookFile[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
  return Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8")) as BookFile));
}

export type ImportOptions = {
  authorEmail: string;
  authorName?: string;
  /** Email of the editor (or admin) who manages these books; defaults to the first admin. */
  editorEmail?: string;
  royaltyPercent?: number;
  /** Replace chapter text of books that were already imported. */
  refreshText?: boolean;
  log?: (msg: string) => void;
};

/** Imports books as published, on-sale titles. Safe to run more than once. */
export async function importBooks(books: BookFile[], opts: ImportOptions) {
  const log = opts.log ?? (() => undefined);
  const email = opts.authorEmail.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("A valid --author-email is required");

  const editorUser = opts.editorEmail
    ? await db.user.findUnique({ where: { email: opts.editorEmail.trim().toLowerCase() } })
    : await db.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  if (!editorUser || (editorUser.role !== "EDITOR" && editorUser.role !== "ADMIN")) {
    throw new Error(opts.editorEmail ? `${opts.editorEmail} is not an editor or admin account` : "Create an admin account first (scripts/users.cjs create-admin)");
  }
  const editor = await db.editorProfile.upsert({ where: { userId: editorUser.id }, update: {}, create: { userId: editorUser.id, contactEmail: editorUser.email, genres: [], languages: [] } });

  // Author account: reuse it if it exists, otherwise create one (password set later with users.cjs set-password or "forgot password").
  let author = await db.user.findUnique({ where: { email }, include: { authorProfile: true } });
  if (author && author.role !== "AUTHOR" && author.role !== "READER") throw new Error(`${email} is a ${author.role} account; use a reader/author account for the author`);
  if (!author) {
    author = await db.user.create({ data: { email, displayName: opts.authorName ?? books[0]?.penName ?? "Author", role: "AUTHOR", passwordHash: "!", wallet: { create: {} } }, include: { authorProfile: true } });
    log(`Created author account ${email} (set its password with: node scripts/users.cjs set-password --email ${email})`);
  }
  let profile = author.authorProfile;
  if (!profile) {
    const referral = await db.referral.upsert({ where: { code: "AA0000" }, update: { authorCount: { increment: 1 } }, create: { code: "AA0000", label: "Direct", authorCount: 1 } });
    profile = await db.authorProfile.create({ data: { userId: author.id, referralId: referral.id, authorNumber: referral.authorCount, internalCode: formatAuthorCode(referral.code, referral.authorCount), editorId: editor.id } });
    if (author.role !== "AUTHOR") {
      await db.user.update({ where: { id: author.id }, data: { role: "AUTHOR" } });
      await db.roleChange.create({ data: { userId: author.id, actorId: editorUser.id, fromRole: author.role, toRole: "AUTHOR", note: "Book import" } });
    }
    log(`Author ID ${profile.internalCode}`);
  }

  const results: { title: string; code: string; status: "created" | "refreshed" | "skipped" }[] = [];
  for (const b of books) {
    const penSlug = slugify(b.penName);
    let pen = await db.penName.findUnique({ where: { slug: penSlug } });
    if (pen && pen.authorId !== profile.id) throw new Error(`Pen name "${b.penName}" belongs to another author`);
    if (!pen) pen = await db.penName.create({ data: { name: b.penName, slug: penSlug, authorId: profile.id, editorId: editor.id } });

    const code = codeForSlug(b.slug);
    const existing = await db.book.findUnique({ where: { code } });
    if (existing) {
      if (opts.refreshText) {
        for (const [i, c] of b.chapters.entries()) {
          await db.chapter.upsert({
            where: { bookId_number: { bookId: existing.id, number: i + 1 } },
            update: { title: c.title, content: c.content, wordCount: countWords(c.content) },
            create: { bookId: existing.id, number: i + 1, title: c.title, content: c.content, wordCount: countWords(c.content) },
          });
        }
        results.push({ title: b.title, code, status: "refreshed" });
      } else {
        results.push({ title: b.title, code, status: "skipped" });
      }
      continue;
    }
    const now = new Date();
    await db.book.create({
      data: {
        code, title: b.title, synopsis: b.synopsis, coverUrl: b.cover, language: b.language, genres: b.genres, ageRating: b.ageRating,
        status: "ON_SALE", lockChapter: b.lockChapter, wholeBookPriceCents: b.priceCents, publishedAt: now, acceptedAt: now,
        submitterId: author.id, penNameId: pen.id, editorId: editor.id,
        chapters: { create: b.chapters.map((c, i) => ({ number: i + 1, title: c.title, content: c.content, wordCount: countWords(c.content) })) },
        contracts: { create: { authorId: profile.id, royaltyPercent: opts.royaltyPercent ?? 50, signedAt: now } },
      },
    });
    results.push({ title: b.title, code, status: "created" });
  }
  for (const r of results) log(`${r.status.padEnd(9)} ${r.code}  ${r.title}`);
  return results;
}

export { slugify };
