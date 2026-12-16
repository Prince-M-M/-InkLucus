import type { AccountStatus, Role } from "@prisma/client";

export type Permission =
  | "book:submit"
  | "book:review-pool"
  | "book:manage"
  | "user:promote-author"
  | "user:manage-staff"
  | "user:moderate"
  | "homepage:propose"
  | "homepage:approve"
  | "finance:view"
  | "finance:adjust"
  | "wallet:use"
  | "wallet:add"
  | "giftcard:use"
  | "engage:comment";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  READER: ["book:submit", "wallet:use", "wallet:add", "giftcard:use", "engage:comment"],
  AUTHOR: ["book:submit", "wallet:use", "wallet:add", "giftcard:use", "engage:comment"],
  EDITOR: ["book:review-pool", "book:manage", "user:promote-author", "homepage:propose", "engage:comment"],
  ACCOUNTING: ["finance:view", "finance:adjust"],
  // Admins hold editor privileges too (emergencies / testing).
  ADMIN: [
    "book:review-pool", "book:manage", "user:promote-author", "user:manage-staff", "user:moderate",
    "homepage:propose", "homepage:approve", "finance:view", "finance:adjust", "engage:comment",
  ],
  // Moderators run the admin area without finance, editing, or power over admins.
  MODERATOR: ["user:moderate", "homepage:approve", "engage:comment"],
};

export const isRestricted = (status: AccountStatus) => status === "RESTRICTED" || status === "RESTRICTED_2";
/** Admin area = admins and moderators. */
export const inAdminArea = (role: Role) => role === "ADMIN" || role === "MODERATOR";

export function can(user: { role: Role; status: AccountStatus } | null, perm: Permission): boolean {
  if (!user || user.status === "BLOCKED") return false;
  // Restricted accounts may only read and spend their wallet on books.
  if (isRestricted(user.status) && (perm === "engage:comment" || perm === "book:submit" || perm === "wallet:add" || perm === "giftcard:use")) return false;
  return ROLE_PERMISSIONS[user.role].includes(perm);
}
