"use server";
import { redirect } from "next/navigation";
import type { AccountStatus, HomepageList, Role } from "@prisma/client";
import { requireAdminArea, requireRole } from "@/lib/guards";
import { hashPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { changeRole, createStaffAccount, reassignEditor } from "@/lib/staff";
import { clearFlags, deleteAccount, resolveAppeal, setAccountStatus } from "@/lib/moderation";
import { proposeSlot, reviewSlot } from "@/lib/homepage";
import { addGenre, removeGenre } from "@/lib/genres";
import { addLanguage, removeLanguage, renameLanguage } from "@/lib/languages";
import { createEvent, deleteEvent, proposeEventBook, reviewEventBook, updateEvent, type EventInput } from "@/lib/events";
import { createResetLinkFor } from "@/lib/password-reset";
import { DomainError } from "@/lib/errors";
import { flash, int, optStr, runAction, str, type FormState } from "@/lib/form";

const ROLES: Role[] = ["READER", "EDITOR", "ACCOUNTING", "MODERATOR", "ADMIN"];
const STATUSES: AccountStatus[] = ["ACTIVE", "RESTRICTED", "RESTRICTED_2", "BLOCKED"];

// ── Admin only ──────────────────────────────────────────────────────────────

export async function changeRoleAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const role = str(form, "role") as Role;
  if (!ROLES.includes(role)) return { error: "Choose an account type" };
  return runAction(() => changeRole(admin.id, str(form, "userId"), role, optStr(form, "note")), "Account type updated.", "/admin");
}

export async function createStaffAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  const password = str(form, "password");
  if (password.length < 10) return { error: "Temporary password must be at least 10 characters" };
  const email = str(form, "email");
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a valid email" };
  const passwordHash = await hashPassword(password);
  return runAction(
    () => createStaffAccount(admin.id, { email, displayName: str(form, "displayName"), role: str(form, "role") as Role, passwordHash }),
    "Staff account created. Share the temporary password with them privately.",
    "/admin",
  );
}

export async function reassignEditorAction(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireRole("ADMIN");
  return runAction(() => reassignEditor(admin.id, str(form, "fromEditorId"), str(form, "toEditorId")), "Authors, pen names and books moved.", "/admin");
}

// ── Admins and moderators ───────────────────────────────────────────────────

export async function setStatusAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  const status = str(form, "status") as AccountStatus;
  if (!STATUSES.includes(status)) return { error: "Choose a status" };
  const days = str(form, "days") ? int(form, "days") : undefined;
  return runAction(() => setAccountStatus(actor.id, str(form, "userId"), status, optStr(form, "reason"), { deleteAfterDays: days }), "Status updated.", "/admin");
}

export async function deleteAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  if (str(form, "confirm") !== "DELETE") return { error: 'Type DELETE to confirm' };
  const res = await runAction(() => deleteAccount(actor.id, str(form, "userId"), str(form, "reason")), "Account deleted. Personal data removed; purchase records kept for accounting.", "/admin");
  if (res?.error) return res;
  redirect("/admin?tab=moderation");
}

export async function clearFlagsAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  return runAction(() => clearFlags(actor.id, str(form, "userId"), optStr(form, "note")), "Flags cleared and recorded in the account history.", "/admin");
}

export async function resetLinkAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  try {
    const link = await createResetLinkFor(actor.id, str(form, "userId"));
    return { ok: `Send this link to the user privately (valid 24 hours, works once): ${link}` };
  } catch (e) {
    if (e instanceof DomainError) return { error: e.message };
    throw e;
  }
}

export async function resolveAppealAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  const reinstate = str(form, "decision") === "reinstate";
  return runAction(() => resolveAppeal(actor.id, str(form, "appealId"), reinstate, str(form, "resolution")), reinstate ? "Account reinstated." : "Appeal declined.", "/admin");
}

export async function reviewSlotAction(form: FormData) {
  const actor = await requireAdminArea();
  await reviewSlot(actor.id, str(form, "slotId"), str(form, "decision") === "approve").catch((e) => {
    if (e?.name !== "DomainError") throw e;
    redirect(`/admin?tab=homepage&period=${str(form, "period")}&error=${encodeURIComponent(e.message)}`);
  });
  redirect(`/admin?tab=homepage&period=${str(form, "period")}`);
}

export async function adminProposeAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  const profile = await db.editorProfile.upsert({ where: { userId: actor.id }, update: {}, create: { userId: actor.id, contactEmail: actor.email, genres: [], languages: [] } });
  const book = await db.book.findUnique({ where: { code: str(form, "bookCode").toUpperCase() } });
  if (!book) return { error: "No book with that code" };
  return runAction(
    () => proposeSlot({ editorProfileId: profile.id, isAdmin: true }, { bookId: book.id, list: str(form, "list") as HomepageList, periodStart: new Date(str(form, "period")) }),
    "Added as a proposal. Approve it below.",
    "/admin",
  );
}

export async function addSocialLinkAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  const { addSocialLink } = await import("@/lib/social");
  return runAction(
    () => addSocialLink(actor.id, { audience: str(form, "audience") as Role, platform: str(form, "platform"), label: str(form, "label"), url: str(form, "url") }),
    "Link added.",
    "/admin",
  );
}

export async function removeSocialLinkAction(form: FormData) {
  const actor = await requireAdminArea();
  const { removeSocialLink } = await import("@/lib/social");
  await removeSocialLink(actor.id, str(form, "id"));
  redirect("/admin?tab=community");
}

export async function addGenreAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  return runAction(() => addGenre(actor.id, str(form, "name")), "Genre added.", "/admin");
}

export async function addLanguageAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  return runAction(() => addLanguage(actor.id, str(form, "code"), str(form, "name")), "Language added.", "/admin?tab=languages");
}

export async function renameLanguageAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  return runAction(() => renameLanguage(actor.id, str(form, "id"), str(form, "name")), "Language renamed.", "/admin?tab=languages");
}

export async function removeLanguageAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  return runAction(() => removeLanguage(actor.id, str(form, "id")), "Language removed.", "/admin?tab=languages");
}

export async function removeGenreAction(form: FormData) {
  const actor = await requireAdminArea();
  const n = await removeGenre(actor.id, str(form, "id")).catch(() => -1);
  await flash(n >= 0 ? `Genre removed${n ? ` from ${n} book${n === 1 ? "" : "s"}` : ""}.` : "Couldn't remove that genre.");
  redirect("/admin?tab=genres");
}

function eventInput(form: FormData): EventInput {
  return {
    title: str(form, "title"),
    subtitle: optStr(form, "subtitle"),
    startsAt: new Date(`${str(form, "startsAt")}T00:00:00Z`),
    endsAt: new Date(`${str(form, "endsAt")}T23:59:59Z`),
    visible: form.get("visible") === "on",
    minAccountAgeDays: str(form, "minAccountAgeDays") ? int(form, "minAccountAgeDays") : 0,
    minPurchases: str(form, "minPurchases") ? int(form, "minPurchases") : 0,
  };
}

export async function saveEventAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  const id = optStr(form, "eventId");
  return runAction(() => (id ? updateEvent(actor.id, id, eventInput(form)) : createEvent(actor.id, eventInput(form))), id ? "Feature updated." : "Feature created.", "/admin");
}

export async function deleteEventAction(form: FormData) {
  const actor = await requireAdminArea();
  await deleteEvent(actor.id, str(form, "eventId")).catch(() => undefined);
  redirect("/admin?tab=events");
}

export async function addEventBookAction(_: FormState, form: FormData): Promise<FormState> {
  const actor = await requireAdminArea();
  const book = await db.book.findUnique({ where: { code: str(form, "bookCode").toUpperCase() } });
  if (!book) return { error: "No book with that code" };
  return runAction(() => proposeEventBook(actor, str(form, "eventId"), book.id), "Book added to the feature.", "/admin");
}

export async function reviewEventBookAction(form: FormData) {
  const actor = await requireAdminArea();
  await reviewEventBook(actor.id, str(form, "entryId"), str(form, "decision") === "approve").catch(() => undefined);
  redirect("/admin?tab=events");
}
