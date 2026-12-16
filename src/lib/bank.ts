import { db } from "./db";
import { DomainError } from "./errors";
import { logEvent } from "./moderation";

export type BankInput = {
  holder: "AUTHOR" | "TRUSTEE";
  bankName: string;
  accountNumber: string;
  accountName: string;
  accountNameEnglish: string;
  bankAddress: string;
  swiftCode: string;
};

const clean = (s: string, max = 200) => s.trim().replace(/\s+/g, " ").slice(0, max);

function validate(d: BankInput): BankInput {
  const v = {
    holder: d.holder === "TRUSTEE" ? "TRUSTEE" : "AUTHOR",
    bankName: clean(d.bankName),
    accountNumber: clean(d.accountNumber, 64).replace(/\s/g, ""),
    accountName: clean(d.accountName),
    accountNameEnglish: clean(d.accountNameEnglish),
    bankAddress: clean(d.bankAddress, 400),
    swiftCode: clean(d.swiftCode, 11).replace(/\s/g, "").toUpperCase(),
  } as BankInput;
  for (const [k, label] of [["bankName", "Beneficiary bank"], ["accountNumber", "Account number"], ["accountName", "Account name"], ["accountNameEnglish", "Account name (in English)"], ["bankAddress", "Bank address"], ["swiftCode", "SWIFT code"]] as const) {
    if (!v[k]) throw new DomainError("INVALID", `${label} is required`);
  }
  if (!/^[A-Z0-9-]{4,64}$/.test(v.accountNumber)) throw new DomainError("INVALID", "Account number should contain only letters and digits");
  if (!/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v.swiftCode)) throw new DomainError("INVALID", "SWIFT codes have 8 or 11 characters, e.g. EABDDJJD");
  return v;
}

/** Authors submit once; the details are then locked until their editor unlocks them. */
export async function submitBankDetails(userId: string, d: BankInput) {
  const author = await db.authorProfile.findUnique({ where: { userId }, include: { bank: true } });
  if (!author) throw new DomainError("FORBIDDEN", "Only authors add bank details");
  if (author.bank && author.bank.status !== "UNLOCKED") throw new DomainError("LOCKED", "Your bank details are locked. Ask your editor to unlock them if they need to change");
  const v = validate(d);
  return db.bankDetails.upsert({
    where: { authorId: author.id },
    update: { ...v, status: "IN_REVIEW", reviewedById: null, reviewedAt: null, submittedAt: new Date() },
    create: { ...v, authorId: author.id },
  });
}

async function authorForEditor(actor: { id: string; role: string; editorProfile: { id: string } | null }, authorId: string) {
  const author = await db.authorProfile.findUnique({ where: { id: authorId }, include: { bank: true } });
  if (!author) throw new DomainError("NOT_FOUND", "Author not found");
  if (actor.role !== "ADMIN" && author.editorId !== actor.editorProfile?.id) throw new DomainError("FORBIDDEN", "This author is not assigned to you");
  if (!author.bank) throw new DomainError("NOT_FOUND", "No bank details yet");
  return author;
}

export async function approveBankDetails(actor: { id: string; role: string; editorProfile: { id: string } | null }, authorId: string, now = new Date()) {
  const author = await authorForEditor(actor, authorId);
  if (author.bank!.status !== "IN_REVIEW") throw new DomainError("INVALID", "These details aren't waiting for review");
  return db.bankDetails.update({ where: { authorId }, data: { status: "APPROVED", reviewedById: actor.id, reviewedAt: now } });
}

/** Lets the author change their details (e.g. new bank); they go back to review when resubmitted. */
export async function unlockBankDetails(actor: { id: string; role: string; editorProfile: { id: string } | null }, authorId: string, note?: string) {
  const author = await authorForEditor(actor, authorId);
  await db.bankDetails.update({ where: { authorId }, data: { status: "UNLOCKED" } });
  await logEvent(author.userId, actor.id, "BANK_DETAILS_UNLOCKED", note?.trim() || "Unlocked for changes");
}
