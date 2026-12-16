import type { AccountStatus, Role } from "@prisma/client";
import { db } from "./db";
import { DomainError } from "./errors";

export const DEFAULT_DELETE_AFTER_DAYS = 30;
/** Level-2 restricted wallets are forfeited to the company after this long. */
export const FORFEIT_AFTER_YEARS = 3;
const DAY = 86_400_000;

export const STATUS_LABEL: Record<AccountStatus, string> = {
  ACTIVE: "Active",
  RESTRICTED: "Restricted (level 1)",
  RESTRICTED_2: "Restricted (level 2, closing)",
  BLOCKED: "Blocked",
};

type Actor = { id: string; role: Role; status: AccountStatus };

/** Admins and moderators run moderation. Moderators can't act on admins or other moderators. */
export async function requireModerator(actorId: string): Promise<Actor> {
  const actor = await db.user.findUnique({ where: { id: actorId } });
  if (!actor || (actor.role !== "ADMIN" && actor.role !== "MODERATOR") || actor.status !== "ACTIVE") throw new DomainError("FORBIDDEN", "Admins and moderators only");
  return actor;
}

export function canModerate(actor: { id: string; role: Role }, target: { id: string; role: Role }) {
  if (actor.id === target.id) return false;
  if (target.role === "ADMIN") return false;
  if (actor.role === "MODERATOR" && target.role === "MODERATOR") return false;
  return actor.role === "ADMIN" || actor.role === "MODERATOR";
}

async function loadTarget(actor: Actor, targetId: string) {
  const target = await db.user.findUnique({ where: { id: targetId } });
  if (!target || target.deletedAt) throw new DomainError("NOT_FOUND", "User not found");
  if (actor.id === target.id) throw new DomainError("FORBIDDEN", "You can't do this to your own account");
  if (!canModerate(actor, target)) throw new DomainError("FORBIDDEN", target.role === "ADMIN" ? "Admin accounts can't be changed here" : "Moderators can't change other moderators");
  return target;
}

export async function logEvent(userId: string, actorId: string | null, type: Parameters<typeof db.accountEvent.create>[0]["data"]["type"], note?: string) {
  return db.accountEvent.create({ data: { userId, actorId, type, note } });
}

export async function flagUser(reporterId: string, targetId: string, reason: string, commentId?: string) {
  const clean = reason.trim().slice(0, 500);
  if (!clean) throw new DomainError("INVALID", "Say why you're reporting this account");
  if (reporterId === targetId) throw new DomainError("INVALID", "You can't report yourself");
  const reporter = await db.user.findUnique({ where: { id: reporterId } });
  if (!reporter || reporter.status === "BLOCKED") throw new DomainError("FORBIDDEN", "Your account can't report others");
  // One flag per reporter per account: reporting again just updates the reason.
  return db.flag.upsert({
    where: { targetId_reporterId: { targetId, reporterId } },
    update: { reason: clean, commentId },
    create: { targetId, reporterId, reason: clean, commentId },
  });
}

/** Accounts with flags, most-flagged first. */
export async function flaggedAccounts() {
  const groups = await db.flag.groupBy({ by: ["targetId"], _count: { _all: true }, _max: { createdAt: true }, orderBy: { _count: { targetId: "desc" } }, take: 100 });
  const users = await db.user.findMany({
    where: { id: { in: groups.map((g) => g.targetId) } },
    include: { flagsReceived: { orderBy: { createdAt: "desc" }, take: 5, include: { reporter: { select: { displayName: true } } } } },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  return groups.flatMap((g) => {
    const user = byId.get(g.targetId);
    return user ? [{ user, count: g._count._all, lastFlaggedAt: g._max.createdAt }] : [];
  });
}

/** Clears an account's flags after review; recorded in the account history. */
export async function clearFlags(actorId: string, targetId: string, note?: string) {
  const actor = await requireModerator(actorId);
  await loadTarget(actor, targetId);
  const { count } = await db.flag.deleteMany({ where: { targetId } });
  await logEvent(targetId, actorId, "FLAGS_CLEARED", `${count} flag${count === 1 ? "" : "s"} cleared${note?.trim() ? `: ${note.trim()}` : ""}`);
  return count;
}

/**
 * Restricted (level 1): can read and spend wallet money on books; can't add money, comment, review or submit.
 * Restricted level 2 (closing): the same; the admin is told when the wallet is empty, and any balance is forfeited after 3 years.
 * Blocked: the user sees the reason; the account is deleted after `deleteAfterDays` unless they appeal (and only once the wallet is empty).
 */
export async function setAccountStatus(
  actorId: string,
  targetId: string,
  status: AccountStatus,
  reason: string | undefined,
  opts: { deleteAfterDays?: number; now?: Date } = {},
) {
  const actor = await requireModerator(actorId);
  const target = await loadTarget(actor, targetId);
  if (status !== "ACTIVE" && !reason?.trim()) throw new DomainError("INVALID", "Give a reason. The user will see it");
  const now = opts.now ?? new Date();
  const days = opts.deleteAfterDays ?? DEFAULT_DELETE_AFTER_DAYS;
  if (!Number.isInteger(days) || days < 1) throw new DomainError("INVALID", "Deletion delay must be at least 1 day");
  const restricted = status === "RESTRICTED" || status === "RESTRICTED_2";
  const updated = await db.user.update({
    where: { id: targetId },
    data: {
      status,
      statusReason: status === "ACTIVE" ? null : reason!.trim(),
      deletionScheduledAt: status === "BLOCKED" ? new Date(now.getTime() + days * DAY) : null,
      // Keep the original start date when only the reason changes, so the 3-year clock isn't reset.
      restrictedAt: restricted ? (target.status === status && target.restrictedAt ? target.restrictedAt : now) : null,
    },
  });
  if (target.status !== status || target.statusReason !== updated.statusReason) {
    await logEvent(targetId, actorId, "STATUS_CHANGED", `${STATUS_LABEL[target.status]} → ${STATUS_LABEL[status]}${reason?.trim() ? `: ${reason.trim()}` : ""}`);
  }
  return updated;
}

export async function submitAppeal(userId: string, message: string) {
  const clean = message.trim().slice(0, 2000);
  if (clean.length < 10) throw new DomainError("INVALID", "Explain your appeal in a few sentences");
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.status === "ACTIVE") throw new DomainError("INVALID", "Your account is not restricted");
  if (await db.appeal.findFirst({ where: { userId, resolved: false } })) throw new DomainError("CONFLICT", "You already have an appeal waiting for review");
  return db.appeal.create({ data: { userId, message: clean } });
}

/** Reinstate (account becomes active) or uphold. An upheld block gets at least 7 more days before deletion. */
export async function resolveAppeal(actorId: string, appealId: string, reinstate: boolean, resolution: string, now = new Date()) {
  const actor = await requireModerator(actorId);
  if (!resolution.trim()) throw new DomainError("INVALID", "Write a reply to the user");
  const appeal = await db.appeal.findUnique({ where: { id: appealId }, include: { user: true } });
  if (!appeal || appeal.resolved) throw new DomainError("NOT_FOUND", "Appeal not found or already resolved");
  await loadTarget(actor, appeal.userId);
  await db.$transaction(async (tx) => {
    await tx.appeal.update({ where: { id: appealId }, data: { resolved: true, reinstated: reinstate, resolution: resolution.trim(), resolvedById: actorId, resolvedAt: now } });
    if (reinstate) {
      await tx.user.update({ where: { id: appeal.userId }, data: { status: "ACTIVE", statusReason: null, deletionScheduledAt: null, restrictedAt: null } });
    } else if (appeal.user.status === "BLOCKED") {
      const minDate = new Date(now.getTime() + 7 * DAY);
      const current = appeal.user.deletionScheduledAt;
      if (!current || current < minDate) await tx.user.update({ where: { id: appeal.userId }, data: { deletionScheduledAt: minDate } });
    }
  });
  await logEvent(appeal.userId, actorId, "STATUS_CHANGED", reinstate ? `Appeal accepted, account reinstated: ${resolution.trim()}` : `Appeal declined: ${resolution.trim()}`);
}

/**
 * Why an account can't be deleted right now (empty list = it can be).
 * Wallets with money can't be deleted (restrict instead), and authors keep their account while they have books.
 */
export async function deletionBlockers(userId: string): Promise<string[]> {
  const user = await db.user.findUnique({ where: { id: userId }, include: { wallet: true, authorProfile: true, editorProfile: true } });
  if (!user) return ["Account not found"];
  const reasons: string[] = [];
  if (user.deletedAt) reasons.push("Already deleted");
  if (user.role === "ADMIN") reasons.push("Admin accounts can't be deleted. Change the account type first");
  if ((user.wallet?.balanceCents ?? 0) > 0) reasons.push("The wallet still has money. Restrict the account (level 2) until it is spent or forfeited");
  if (user.authorProfile) {
    const books = await db.book.count({ where: { status: { not: "DELETED" }, OR: [{ submitterId: user.id }, { penName: { authorId: user.authorProfile.id } }] } });
    if (books > 0) reasons.push(`The author still has ${books} book${books === 1 ? "" : "s"}. An editor must delete them first`);
  }
  if (user.editorProfile) {
    const managed = await db.book.count({ where: { OR: [{ editorId: user.editorProfile.id }, { reviewingEditorId: user.editorProfile.id, status: "UNDER_REVIEW" }], status: { not: "DELETED" } } });
    const authors = await db.authorProfile.count({ where: { editorId: user.editorProfile.id } });
    if (managed + authors > 0) reasons.push("This editor still manages authors or books. Hand them over first");
  }
  return reasons;
}

/** Removes personal data and public content. Purchases and wallet history stay (anonymised) for accounting. */
async function anonymise(id: string, now: Date) {
  await db.$transaction([
    db.comment.deleteMany({ where: { replies: { none: {} }, userId: id } }),
    db.comment.updateMany({ where: { userId: id }, data: { body: "[deleted]" } }),
    db.review.deleteMany({ where: { userId: id } }),
    db.wishlistItem.deleteMany({ where: { userId: id } }),
    db.bookLike.deleteMany({ where: { userId: id } }),
    db.readingProgress.deleteMany({ where: { userId: id } }),
    db.flag.deleteMany({ where: { OR: [{ reporterId: id }, { targetId: id }] } }),
    db.authorDetails.deleteMany({ where: { userId: id } }),
    db.passwordResetToken.deleteMany({ where: { userId: id } }),
    db.user.update({
      where: { id },
      data: {
        email: `${id}@deleted.invalid`, displayName: "Deleted user", passwordHash: "!", dateOfBirth: null,
        status: "BLOCKED", statusReason: "Deleted", deletionScheduledAt: null, deletedAt: now, sessionVersion: { increment: 1 },
      },
    }),
  ]);
}

export async function deleteAccount(actorId: string, targetId: string, reason: string, now = new Date()) {
  const actor = await requireModerator(actorId);
  await loadTarget(actor, targetId);
  if (!reason.trim()) throw new DomainError("INVALID", "Give a reason for the account history");
  const blockers = await deletionBlockers(targetId);
  if (blockers.length) throw new DomainError("BLOCKED", blockers[0]);
  await anonymise(targetId, now);
  await logEvent(targetId, actorId, "ACCOUNT_DELETED", reason.trim());
}

/** Roles that must be removed by an admin, not by the person themselves (they hold work or money for others). */
const SELF_DELETE_ROLES: Role[] = ["READER", "AUTHOR"];

/**
 * A reader or author deletes their own account (required by the app stores). Money left in the wallet
 * is forfeited only when the person explicitly agrees; authors must have their books removed first.
 */
export async function deleteOwnAccount(userId: string, opts: { forfeitBalance: boolean }, now = new Date()) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { wallet: true } });
  if (!user || user.deletedAt) throw new DomainError("NOT_FOUND", "Account not found");
  if (!SELF_DELETE_ROLES.includes(user.role)) throw new DomainError("FORBIDDEN", "Staff accounts are closed by an admin. Ask an admin to change your account type first.");
  const balance = user.wallet?.balanceCents ?? 0;
  if (balance > 0 && !opts.forfeitBalance) throw new DomainError("BALANCE", `Your wallet still has ${(balance / 100).toFixed(2)}. Spend it, or tick the box to give it up.`);
  const blockers = (await deletionBlockers(userId)).filter((r) => !r.startsWith("The wallet"));
  if (blockers.some((r) => r.startsWith("The author"))) throw new DomainError("BLOCKED", "You still have books on InkLucus. Ask your editor to remove them, then delete your account.");
  if (blockers.length) throw new DomainError("BLOCKED", blockers[0]);
  if (balance > 0 && user.wallet) {
    const w = user.wallet;
    await db.$transaction(async (tx) => {
      const fresh = await tx.wallet.findUniqueOrThrow({ where: { id: w.id } });
      if (fresh.balanceCents <= 0) return;
      await tx.wallet.update({ where: { id: w.id }, data: { balanceCents: 0 } });
      await tx.ledgerEntry.create({ data: { walletId: w.id, type: "FORFEIT", amountCents: -fresh.balanceCents, note: "Given up by the account holder when deleting their account" } });
    });
  }
  await anonymise(userId, now);
  await logEvent(userId, userId, "ACCOUNT_DELETED", balance > 0 ? `Deleted by the account holder; balance of ${(balance / 100).toFixed(2)} given up` : "Deleted by the account holder");
}

/**
 * Scheduled job. Deletes blocked accounts whose grace period ended with no pending appeal,
 * unless something prevents it (wallet money, books); those appear in the admin's attention list.
 */
export async function purgeBlockedAccounts(now = new Date()) {
  const due = await db.user.findMany({
    where: { status: "BLOCKED", deletedAt: null, deletionScheduledAt: { lte: now }, appeals: { none: { resolved: false } } },
    select: { id: true },
  });
  let deleted = 0;
  for (const { id } of due) {
    if ((await deletionBlockers(id)).length) continue;
    await anonymise(id, now);
    await logEvent(id, null, "ACCOUNT_DELETED", "Block period ended with no appeal");
    deleted++;
  }
  return deleted;
}

/** Scheduled job. Level-2 accounts restricted for 3 years lose their remaining balance to the company. */
export async function forfeitLevel2Wallets(now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - FORFEIT_AFTER_YEARS);
  const users = await db.user.findMany({ where: { status: "RESTRICTED_2", deletedAt: null, restrictedAt: { lte: cutoff }, wallet: { balanceCents: { gt: 0 } } }, include: { wallet: true } });
  for (const u of users) {
    const w = u.wallet!;
    await db.$transaction(async (tx) => {
      const fresh = await tx.wallet.findUniqueOrThrow({ where: { id: w.id } });
      if (fresh.balanceCents <= 0) return;
      await tx.wallet.update({ where: { id: w.id }, data: { balanceCents: 0 } });
      await tx.ledgerEntry.create({ data: { walletId: w.id, type: "FORFEIT", amountCents: -fresh.balanceCents, note: `Level-2 restriction for ${FORFEIT_AFTER_YEARS} years` } });
    });
    await logEvent(u.id, null, "WALLET_FORFEITED", `Balance of ${(w.balanceCents / 100).toFixed(2)} forfeited after ${FORFEIT_AFTER_YEARS} years of level-2 restriction. The account can now be deleted.`);
  }
  return users.length;
}

/** Accounts that need an admin decision: ready to delete, or overdue but blocked by something. */
export async function attentionList(now = new Date()) {
  const candidates = await db.user.findMany({
    where: { deletedAt: null, OR: [{ status: "RESTRICTED_2" }, { status: "BLOCKED", deletionScheduledAt: { lte: now } }] },
    include: { wallet: true },
    orderBy: { updatedAt: "asc" },
    take: 200,
  });
  const out = [];
  for (const u of candidates) {
    const blockers = await deletionBlockers(u.id);
    const pendingAppeal = await db.appeal.count({ where: { userId: u.id, resolved: false } });
    if (u.status === "RESTRICTED_2" && blockers.length === 0) out.push({ user: u, ready: true, note: "Wallet is empty: this account can now be deleted" });
    else if (u.status === "BLOCKED" && !pendingAppeal && blockers.length) out.push({ user: u, ready: false, note: `Block period is over but it can't be deleted: ${blockers[0]}` });
  }
  return out;
}
