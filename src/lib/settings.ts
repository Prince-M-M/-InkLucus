import { db } from "./db";
import { config } from "./config";
import { DomainError } from "./errors";

const KEYS = { royaltyCostPercent: "royalty_cost_percent" } as const;

/** Platform costs (%) deducted from gross sales before authors' royalty %. Set by accounting in the app. */
export async function royaltyCostPercent(): Promise<number> {
  const row = await db.setting.findUnique({ where: { key: KEYS.royaltyCostPercent } });
  const v = row ? Number(row.value) : config().ROYALTY_COST_DEDUCTION_PERCENT;
  return Number.isFinite(v) ? v : 0;
}

export async function setRoyaltyCostPercent(actorId: string, percent: number) {
  const actor = await db.user.findUnique({ where: { id: actorId } });
  if (!actor || (actor.role !== "ACCOUNTING" && actor.role !== "ADMIN") || actor.status !== "ACTIVE") throw new DomainError("FORBIDDEN", "Accounting and admins only");
  if (!Number.isInteger(percent) || percent < 0 || percent > 90) throw new DomainError("INVALID", "Costs must be a whole number from 0 to 90%");
  await db.setting.upsert({ where: { key: KEYS.royaltyCostPercent }, update: { value: String(percent), updatedBy: actorId }, create: { key: KEYS.royaltyCostPercent, value: String(percent), updatedBy: actorId } });
}
