import { db } from "./db";
import { DomainError } from "./errors";
import { countWords, MAX_CHAPTER_CHARS } from "./manuscript";

type Staff = { id: string; role: string; editorProfile: { id: string } | null };

/** The book's editor (or its reviewing editor) and admins may manage a book. */
async function manageableBook(actor: Staff, bookId: string) {
  const book = await db.book.findUnique({ where: { id: bookId } });
  if (!book || book.status === "DELETED") throw new DomainError("NOT_FOUND", "Book not found");
  const mine = !!actor.editorProfile && (book.editorId === actor.editorProfile.id || book.reviewingEditorId === actor.editorProfile.id);
  if (actor.role !== "ADMIN" && !mine) throw new DomainError("FORBIDDEN", "Not your book");
  return book;
}

/**
 * Removes a book from the site (contract not signed, copyright infringement, contract ended…).
 * Sales records stay for accounting; readers can no longer open it.
 */
export async function deleteBook(actor: Staff, bookId: string, reason: string, now = new Date()) {
  const book = await manageableBook(actor, bookId);
  if (!reason.trim()) throw new DomainError("INVALID", "Give a reason for deleting the book");
  await db.$transaction([
    db.homepageSlot.deleteMany({ where: { bookId } }),
    db.featureEventEntry.deleteMany({ where: { bookId } }),
    db.wishlistItem.deleteMany({ where: { bookId } }),
    db.book.update({ where: { id: bookId }, data: { status: "DELETED", deletedAt: now, deletedReason: reason.trim().slice(0, 500), editionGroup: null } }),
  ]);
  return book;
}

/**
 * Deletes one chapter and renumbers the ones after it, keeping sections, the free-chapter limit
 * and readers' bookmarks pointing at the same text.
 */
export async function deleteChapter(actor: Staff, bookId: string, number: number) {
  const book = await manageableBook(actor, bookId);
  return db.$transaction(async (tx) => {
    const ch = await tx.chapter.findUnique({ where: { bookId_number: { bookId, number } } });
    if (!ch) throw new DomainError("NOT_FOUND", "Chapter not found");
    const total = await tx.chapter.count({ where: { bookId } });
    if (total <= 1) throw new DomainError("INVALID", "A book needs at least one chapter. Delete the book instead");
    await tx.chapter.delete({ where: { id: ch.id } });
    // Shift later chapters down one at a time (ascending) so the (bookId, number) unique key never collides.
    const later = await tx.chapter.findMany({ where: { bookId, number: { gt: number } }, orderBy: { number: "asc" }, select: { id: true, number: true } });
    for (const c of later) await tx.chapter.update({ where: { id: c.id }, data: { number: c.number - 1 } });
    // Sections: ranges after the chapter shift down; the range containing it shrinks.
    const sections = await tx.section.findMany({ where: { bookId }, orderBy: { index: "asc" }, include: { _count: { select: { purchases: true } } } });
    for (const s of sections) {
      if (s.firstChapter > number) await tx.section.update({ where: { id: s.id }, data: { firstChapter: s.firstChapter - 1, lastChapter: s.lastChapter - 1 } });
      else if (s.lastChapter >= number) {
        if (s.firstChapter === s.lastChapter && s._count.purchases === 0) await tx.section.delete({ where: { id: s.id } });
        else if (s.firstChapter !== s.lastChapter) await tx.section.update({ where: { id: s.id }, data: { lastChapter: s.lastChapter - 1 } });
      }
    }
    if (book.lockChapter != null && book.lockChapter > number) await tx.book.update({ where: { id: bookId }, data: { lockChapter: book.lockChapter - 1 } });
    await tx.readingProgress.updateMany({ where: { bookId, lastChapter: { gt: number } }, data: { lastChapter: { decrement: 1 } } });
    await tx.readingProgress.updateMany({ where: { bookId, lastChapter: { gt: total - 1 } }, data: { lastChapter: total - 1 } });
    return ch;
  });
}

/** Authors edit their own chapters; editors and admins edit the books they manage. */
export async function updateChapter(actor: Staff & { authorProfile?: { id: string } | null }, chapterId: string, title: string, content: string) {
  const ch = await db.chapter.findUnique({ where: { id: chapterId }, include: { book: { include: { penName: true } } } });
  if (!ch || ch.book.status === "DELETED") throw new DomainError("NOT_FOUND", "Chapter not found");
  const isAuthor = !!actor.authorProfile && (ch.book.penName?.authorId === actor.authorProfile.id || ch.book.submitterId === actor.id);
  const isEditor = !!actor.editorProfile && (ch.book.editorId === actor.editorProfile.id || ch.book.reviewingEditorId === actor.editorProfile.id);
  if (!isAuthor && !isEditor && actor.role !== "ADMIN") throw new DomainError("FORBIDDEN", "You can't edit this chapter");
  const text = content.trim();
  if (!text) throw new DomainError("INVALID", "Chapter is empty");
  if (text.length > MAX_CHAPTER_CHARS) throw new DomainError("INVALID", "Chapter is too long");
  return db.chapter.update({ where: { id: chapterId }, data: { title: title.trim() || `Chapter ${ch.number}`, content: text, wordCount: countWords(text) } });
}

async function requireTarget(toEditorId: string) {
  const to = await db.editorProfile.findUnique({ where: { id: toEditorId }, include: { user: true } });
  if (!to || (to.user.role !== "EDITOR" && to.user.role !== "ADMIN") || to.user.status !== "ACTIVE") throw new DomainError("INVALID", "Choose an active editor");
  return to;
}

/** Moves an author (their main editor, every pen name, and their books) to another editor to balance workload. */
export async function transferAuthor(actor: Staff, authorId: string, toEditorId: string) {
  const author = await db.authorProfile.findUnique({ where: { id: authorId } });
  if (!author) throw new DomainError("NOT_FOUND", "Author not found");
  if (actor.role !== "ADMIN" && author.editorId !== actor.editorProfile?.id) throw new DomainError("FORBIDDEN", "This author is not assigned to you");
  await requireTarget(toEditorId);
  const pens = await db.penName.findMany({ where: { authorId }, select: { id: true } });
  const bookWhere = { OR: [{ penNameId: { in: pens.map((p) => p.id) } }, { submitterId: author.userId }], status: { not: "DELETED" as const } };
  await db.$transaction([
    db.authorProfile.update({ where: { id: authorId }, data: { editorId: toEditorId } }),
    db.penName.updateMany({ where: { authorId }, data: { editorId: toEditorId } }),
    db.book.updateMany({ where: { ...bookWhere, editorId: { not: null } }, data: { editorId: toEditorId } }),
    db.book.updateMany({ where: { ...bookWhere, status: "UNDER_REVIEW" }, data: { reviewingEditorId: toEditorId } }),
  ]);
}

/** Moves one pen name (and its books) to another editor, e.g. a genre specialist. */
export async function transferPenName(actor: Staff, penNameId: string, toEditorId: string) {
  const pen = await db.penName.findUnique({ where: { id: penNameId }, include: { author: true } });
  if (!pen) throw new DomainError("NOT_FOUND", "Pen name not found");
  const mine = !!actor.editorProfile && (pen.editorId === actor.editorProfile.id || pen.author.editorId === actor.editorProfile.id);
  if (actor.role !== "ADMIN" && !mine) throw new DomainError("FORBIDDEN", "This pen name is not assigned to you");
  await requireTarget(toEditorId);
  await db.$transaction([
    db.penName.update({ where: { id: penNameId }, data: { editorId: toEditorId } }),
    db.book.updateMany({ where: { penNameId, status: { not: "DELETED" }, editorId: { not: null } }, data: { editorId: toEditorId } }),
  ]);
}
