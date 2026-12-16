import { db } from "./db";
import { DomainError } from "./errors";
import { requireModerator } from "./moderation";
import { bookCardSelect } from "./catalog";

const DAY = 86_400_000;

export type EventInput = { title: string; subtitle?: string; startsAt: Date; endsAt: Date; visible: boolean; minAccountAgeDays: number; minPurchases: number };

function validate(d: EventInput) {
  if (!d.title.trim() || d.title.trim().length > 80) throw new DomainError("INVALID", "Give the feature a title (up to 80 characters)");
  if (Number.isNaN(d.startsAt.getTime()) || Number.isNaN(d.endsAt.getTime()) || d.endsAt <= d.startsAt) throw new DomainError("INVALID", "The end date must be after the start date");
  for (const n of [d.minAccountAgeDays, d.minPurchases]) if (!Number.isInteger(n) || n < 0) throw new DomainError("INVALID", "Rules must be whole numbers of 0 or more");
}

export async function createEvent(actorId: string, d: EventInput) {
  await requireModerator(actorId);
  validate(d);
  return db.featureEvent.create({ data: { ...d, title: d.title.trim(), subtitle: d.subtitle?.trim() || null } });
}

export async function updateEvent(actorId: string, id: string, d: EventInput) {
  await requireModerator(actorId);
  validate(d);
  return db.featureEvent.update({ where: { id }, data: { ...d, title: d.title.trim(), subtitle: d.subtitle?.trim() || null } });
}

export async function deleteEvent(actorId: string, id: string) {
  await requireModerator(actorId);
  await db.featureEvent.delete({ where: { id } });
}

/** Editors submit their own on-sale books for an event; admins and moderators can add any. */
export async function proposeEventBook(actor: { id: string; role: string; editorProfile: { id: string } | null }, eventId: string, bookId: string) {
  const event = await db.featureEvent.findUnique({ where: { id: eventId } });
  if (!event || event.endsAt <= new Date()) throw new DomainError("INVALID", "That feature has ended");
  const book = await db.book.findUnique({ where: { id: bookId } });
  if (!book || book.status !== "ON_SALE") throw new DomainError("INVALID", "Only books on sale can be featured");
  const staff = actor.role === "ADMIN" || actor.role === "MODERATOR";
  if (!staff && book.editorId !== actor.editorProfile?.id) throw new DomainError("FORBIDDEN", "You can only submit your own books");
  try {
    return await db.featureEventEntry.create({ data: { eventId, bookId, proposedById: actor.id, status: staff ? "APPROVED" : "PROPOSED" } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") throw new DomainError("CONFLICT", "That book is already in this feature");
    throw e;
  }
}

export async function reviewEventBook(actorId: string, entryId: string, approve: boolean) {
  await requireModerator(actorId);
  return db.featureEventEntry.update({ where: { id: entryId }, data: { status: approve ? "APPROVED" : "DECLINED" } });
}

/** Whether a viewer qualifies for an event (0/0 rules = everyone, including visitors). */
export async function qualifies(event: { minAccountAgeDays: number; minPurchases: number }, viewer: { id: string; createdAt: Date } | null, now = new Date()) {
  if (event.minAccountAgeDays === 0 && event.minPurchases === 0) return true;
  if (!viewer) return false;
  if (viewer.createdAt.getTime() > now.getTime() - event.minAccountAgeDays * DAY) return false;
  if (event.minPurchases > 0 && (await db.purchase.count({ where: { userId: viewer.id } })) < event.minPurchases) return false;
  return true;
}

/** Events to show on the home page for this viewer, with their approved books. */
export async function activeEventsFor(viewer: { id: string; createdAt: Date } | null, now = new Date()) {
  const events = await db.featureEvent.findMany({
    where: { visible: true, startsAt: { lte: now }, endsAt: { gt: now } },
    orderBy: { startsAt: "asc" },
    include: { entries: { where: { status: "APPROVED", book: { status: "ON_SALE" } }, include: { book: { select: bookCardSelect } } } },
  });
  const out = [];
  for (const e of events) if (e.entries.length && (await qualifies(e, viewer, now))) out.push({ ...e, books: e.entries.map((x) => x.book) });
  return out;
}
