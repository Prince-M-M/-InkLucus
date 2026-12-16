import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import {
  canModerate, clearFlags, deleteAccount, deleteOwnAccount, deletionBlockers, flagUser, forfeitLevel2Wallets, purgeBlockedAccounts, setAccountStatus,
} from "@/lib/moderation";
import { buyGiftCard, purchaseMedia, redeemGiftCard, topUp, transfer, purchaseBook } from "@/lib/wallet";
import { mediaAccess } from "@/lib/reading";
import { approveBankDetails, submitBankDetails, unlockBankDetails } from "@/lib/bank";
import { deleteBook, deleteChapter, transferAuthor, transferPenName } from "@/lib/editorial";
import { addGenre, removeGenre, validateGenres } from "@/lib/genres";
import { addLanguage, languageCodes, removeLanguage, renameLanguage } from "@/lib/languages";
import { submitBook } from "@/lib/submissions";
import { activeEventsFor, createEvent, proposeEventBook, qualifies, reviewEventBook } from "@/lib/events";
import { royaltyCostPercent, setRoyaltyCostPercent } from "@/lib/settings";
import { lastCompletedPeriod, monthPeriod, royaltyFor } from "@/lib/royalties";
import { createResetLinkFor } from "@/lib/password-reset";
import { can } from "@/lib/rbac";
import { safeRemoteMediaUrl } from "@/lib/media";
import { isStoreAppUserAgent } from "@/lib/app-mode";
import { speechChunks } from "@/lib/speech";
import { config } from "@/lib/config";
import { fund, makeBook, makeEditor, makeUser, resetDb } from "./helpers";

beforeEach(resetDb);
afterAll(() => db.$disconnect());

const DAY = 86_400_000;
const bank = { holder: "AUTHOR" as const, bankName: "CBZ Bank", accountNumber: "0123 4567 89", accountName: "T Moyo", accountNameEnglish: "T Moyo", bankAddress: "Harare, Zimbabwe", swiftCode: "cozwzwha" };

describe("moderator role", () => {
  it("can moderate readers but not admins or other moderators, and has no finance or editor powers", async () => {
    const mod = await makeUser("MODERATOR"), mod2 = await makeUser("MODERATOR"), admin = await makeUser("ADMIN"), r = await makeUser();
    expect(canModerate(mod, r)).toBe(true);
    expect(canModerate(mod, admin)).toBe(false);
    expect(canModerate(mod, mod2)).toBe(false);
    await expect(setAccountStatus(mod.id, admin.id, "BLOCKED", "x")).rejects.toThrow();
    await setAccountStatus(mod.id, r.id, "RESTRICTED", "Spam");
    expect(can(mod, "user:moderate")).toBe(true);
    expect(can(mod, "finance:adjust")).toBe(false);
  });
});

describe("account deletion", () => {
  it("refuses accounts with money, admins, and authors who still have books; logs the deletion", async () => {
    const admin = await makeUser("ADMIN"), r = await makeUser(), rich = await makeUser(), other = await makeUser("ADMIN");
    const { authorUser } = await makeBook();
    await fund(rich.id, 500);
    expect(await deletionBlockers(rich.id)).toEqual([expect.stringMatching(/wallet still has money/)]);
    expect((await deletionBlockers(authorUser.id))[0]).toMatch(/still has 1 book/);
    expect((await deletionBlockers(other.id))[0]).toMatch(/Admin accounts/);
    await expect(deleteAccount(admin.id, rich.id, "asked")).rejects.toThrow(/wallet/);
    await expect(deleteAccount(admin.id, r.id, " ")).rejects.toThrow(/reason/);
    await deleteAccount(admin.id, r.id, "Requested by email");
    const gone = await db.user.findUniqueOrThrow({ where: { id: r.id }, include: { accountEvents: true } });
    expect(gone.deletedAt).not.toBeNull();
    expect(gone.email).toBe(`${r.id}@deleted.invalid`);
    expect(gone.accountEvents.map((e) => e.type)).toContain("ACCOUNT_DELETED");
  });

  it("authors become deletable once an editor deletes all their books", async () => {
    const admin = await makeUser("ADMIN");
    const { book, authorUser, editorUser, editor } = await makeBook();
    await expect(deleteBook({ ...editorUser, editorProfile: editor }, book.id, " ")).rejects.toThrow(/reason/);
    await deleteBook({ ...editorUser, editorProfile: editor }, book.id, "Contract terminated");
    expect((await db.book.findUniqueOrThrow({ where: { id: book.id } })).status).toBe("DELETED");
    expect(await deletionBlockers(authorUser.id)).toEqual([]);
    await deleteAccount(admin.id, authorUser.id, "Left the platform");
  });

  it("the scheduled purge skips blocked accounts that still hold money", async () => {
    const admin = await makeUser("ADMIN"), a = await makeUser(), b = await makeUser();
    await fund(b.id, 100);
    const now = new Date();
    await setAccountStatus(admin.id, a.id, "BLOCKED", "Abuse", { deleteAfterDays: 1, now });
    await setAccountStatus(admin.id, b.id, "BLOCKED", "Abuse", { deleteAfterDays: 1, now });
    await purgeBlockedAccounts(new Date(now.getTime() + 2 * DAY));
    expect((await db.user.findUniqueOrThrow({ where: { id: a.id } })).deletedAt).not.toBeNull();
    expect((await db.user.findUniqueOrThrow({ where: { id: b.id } })).deletedAt).toBeNull();
  });

  it("people can delete their own account, giving up any balance only if they agree", async () => {
    const r = await makeUser(), ed = await makeUser("EDITOR");
    await fund(r.id, 300);
    await expect(deleteOwnAccount(r.id, { forfeitBalance: false })).rejects.toThrow(/wallet still has 3.00/);
    await expect(deleteOwnAccount(ed.id, { forfeitBalance: true })).rejects.toThrow(/Staff/);
    await deleteOwnAccount(r.id, { forfeitBalance: true });
    const w = await db.wallet.findUniqueOrThrow({ where: { userId: r.id }, include: { entries: true } });
    expect(w.balanceCents).toBe(0);
    expect(w.entries.find((e) => e.type === "FORFEIT")?.amountCents).toBe(-300);
    expect((await db.user.findUniqueOrThrow({ where: { id: r.id } })).deletedAt).not.toBeNull();
  });
});

describe("restrictions", () => {
  it("restricted accounts can spend on books but can't add money in any way", async () => {
    const admin = await makeUser("ADMIN"), r = await makeUser(), friend = await makeUser();
    const { book } = await makeBook({ price: 200 });
    await fund(r.id, 1000);
    await fund(friend.id, 1000);
    await setAccountStatus(admin.id, r.id, "RESTRICTED_2", "Closing account");
    expect(can({ ...r, status: "RESTRICTED_2" }, "wallet:add")).toBe(false);
    await expect(topUp(r.id, 500, "ref-1")).rejects.toThrow();
    await expect(transfer(friend.id, r.email, 100)).rejects.toThrow();
    const card = await buyGiftCard(friend.id, 100);
    await expect(redeemGiftCard(r.id, card.code)).rejects.toThrow();
    await expect(buyGiftCard(r.id, 100)).rejects.toThrow();
    await purchaseBook(r.id, book.id);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: r.id } })).balanceCents).toBe(800);
  });

  it("level-2 wallets are forfeited after 3 years, keeping the original restriction date", async () => {
    const admin = await makeUser("ADMIN"), r = await makeUser();
    await fund(r.id, 450);
    const start = new Date("2023-01-10T00:00:00Z");
    await setAccountStatus(admin.id, r.id, "RESTRICTED_2", "Closing", { now: start });
    await setAccountStatus(admin.id, r.id, "RESTRICTED_2", "Closing: reason updated", { now: new Date("2024-05-01T00:00:00Z") });
    expect((await db.user.findUniqueOrThrow({ where: { id: r.id } })).restrictedAt).toEqual(start);
    expect(await forfeitLevel2Wallets(new Date("2025-12-31T00:00:00Z"))).toBe(0);
    expect(await forfeitLevel2Wallets(new Date("2026-01-11T00:00:00Z"))).toBe(1);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: r.id } })).balanceCents).toBe(0);
    expect(await deletionBlockers(r.id)).toEqual([]);
  });

  it("clearing flags is recorded in the account history", async () => {
    const admin = await makeUser("ADMIN"), a = await makeUser(), b = await makeUser();
    await flagUser(a.id, b.id, "spam");
    await clearFlags(admin.id, b.id, "Reviewed: not spam");
    expect(await db.flag.count({ where: { targetId: b.id } })).toBe(0);
    expect((await db.accountEvent.findFirstOrThrow({ where: { userId: b.id } })).type).toBe("FLAGS_CLEARED");
  });

  it("admins can create a reset link when email isn't working", async () => {
    const admin = await makeUser("ADMIN"), r = await makeUser(), mod = await makeUser("MODERATOR");
    const link = await createResetLinkFor(admin.id, r.id);
    expect(String(typeof link === "string" ? link : JSON.stringify(link))).toMatch(/reset-password/);
    await expect(createResetLinkFor(mod.id, admin.id)).rejects.toThrow();
  });
});

describe("gift cards", () => {
  it("are valid for 3 years even if the server is configured with a shorter period", async () => {
    expect(config().GIFT_CARD_VALIDITY_DAYS).toBeGreaterThanOrEqual(1095);
    const r = await makeUser();
    await fund(r.id, 500);
    const now = new Date("2026-12-16T00:00:00Z");
    const card = await buyGiftCard(r.id, 100, now);
    expect(Math.round((card.expiresAt.getTime() - now.getTime()) / DAY)).toBeGreaterThanOrEqual(1095);
  });
});

describe("royalties", () => {
  it("are monthly, with a cost percentage accounting can change", async () => {
    expect(monthPeriod(new Date("2026-12-16T10:00:00Z"))).toEqual({ start: new Date("2026-12-01T00:00:00Z"), end: new Date("2027-01-01T00:00:00Z") });
    expect(lastCompletedPeriod(new Date("2026-12-16T10:00:00Z")).start).toEqual(new Date("2026-11-01T00:00:00Z"));
    expect(royaltyFor(1000, 50, 20)).toBe(400);
    const acct = await makeUser("ACCOUNTING"), ed = await makeUser("EDITOR");
    await expect(setRoyaltyCostPercent(ed.id, 10)).rejects.toThrow(/Accounting/);
    await expect(setRoyaltyCostPercent(acct.id, 95)).rejects.toThrow(/0 to 90/);
    await setRoyaltyCostPercent(acct.id, 15);
    expect(await royaltyCostPercent()).toBe(15);
  });
});

describe("author bank details", () => {
  it("lock after submission until the editor unlocks them", async () => {
    const { author, authorUser, editorUser, editor } = await makeBook();
    const ed = { ...editorUser, editorProfile: editor };
    await expect(submitBankDetails(authorUser.id, { ...bank, swiftCode: "BAD" })).rejects.toThrow(/SWIFT/);
    const saved = await submitBankDetails(authorUser.id, bank);
    expect([saved.accountNumber, saved.swiftCode, saved.status]).toEqual(["0123456789", "COZWZWHA", "IN_REVIEW"]);
    await expect(submitBankDetails(authorUser.id, bank)).rejects.toThrow(/locked/);
    const stranger = await makeEditor();
    await expect(approveBankDetails(stranger.user, author.id)).rejects.toThrow(/not assigned/);
    await approveBankDetails(ed, author.id);
    await unlockBankDetails(ed, author.id, "Changed bank");
    await submitBankDetails(authorUser.id, { ...bank, bankName: "Stanbic" });
    expect((await db.bankDetails.findUniqueOrThrow({ where: { authorId: author.id } })).status).toBe("IN_REVIEW");
  });
});

describe("editorial tools", () => {
  it("delete chapters (renumbering the rest) and transfer authors and pen names", async () => {
    const { book, author, pen, editorUser, editor } = await makeBook({ chapters: 3 });
    const ed = { ...editorUser, editorProfile: editor };
    await deleteChapter(ed, book.id, 2);
    const left = await db.chapter.findMany({ where: { bookId: book.id }, orderBy: { number: "asc" } });
    expect(left.map((c) => [c.number, c.title])).toEqual([[1, "C1"], [2, "C3"]]);
    const other = await makeEditor();
    await transferPenName(ed, pen.id, other.profile.id);
    expect((await db.penName.findUniqueOrThrow({ where: { id: pen.id } })).editorId).toBe(other.profile.id);
    await transferAuthor(ed, author.id, other.profile.id);
    expect((await db.authorProfile.findUniqueOrThrow({ where: { id: author.id } })).editorId).toBe(other.profile.id);
    await expect(transferAuthor(ed, author.id, editor.id)).rejects.toThrow(/not assigned/);
  });
});

describe("genres", () => {
  it("are managed by admins, up to 5 per book", async () => {
    const admin = await makeUser("ADMIN"), r = await makeUser();
    await expect(addGenre(r.id, "Afrofuturism")).rejects.toThrow();
    const g = await addGenre(admin.id, "  Afrofuturism ");
    await expect(addGenre(admin.id, "afrofuturism")).rejects.toThrow(/exists/);
    expect(await validateGenres(["Afrofuturism", "Fantasy", "Fantasy"])).toEqual(["Afrofuturism", "Fantasy"]);
    await expect(validateGenres(["Fantasy", "Romance", "Drama", "Poetry", "Mystery", "Thriller"])).rejects.toThrow(/1–5/);
    await expect(validateGenres(["Nope"])).rejects.toThrow(/Unknown/);
    const { book } = await makeBook({ genres: ["Afrofuturism", "Fantasy"] });
    expect(await removeGenre(admin.id, g.id)).toBe(1);
    expect((await db.book.findUniqueOrThrow({ where: { id: book.id } })).genres).toEqual(["Fantasy"]);
  });
});

describe("languages", () => {
  it("admins add languages; books can then use them; a language in use can't be removed", async () => {
    const admin = await makeUser("ADMIN"), r = await makeUser();
    expect(await languageCodes()).toEqual(expect.arrayContaining(["en", "sn", "nd"]));
    await expect(addLanguage(r.id, "zu", "isiZulu")).rejects.toThrow();
    await expect(addLanguage(admin.id, "Zulu", "isiZulu")).rejects.toThrow(/code/);
    await expect(addLanguage(admin.id, "en", "Inglish")).rejects.toThrow(/already exists/);
    const zu = await addLanguage(admin.id, " ZU ", "Zulu");
    expect(zu.code).toBe("zu");
    await renameLanguage(admin.id, zu.id, "isiZulu");
    const book = { title: "Inkosi", synopsis: "A story about a king and his three daughters.", genres: ["Drama"], ageRating: "ALL" as const, estimatedWords: 5000, chapters: [{ title: "One", content: "Kwasukasukela." }] };
    await expect(submitBook(r.id, { ...book, language: "xx" })).rejects.toThrow(/listed languages/);
    await submitBook(r.id, { ...book, language: "zu" });
    await expect(removeLanguage(admin.id, zu.id)).rejects.toThrow(/1 book uses isiZulu/);
    await db.book.updateMany({ where: { language: "zu" }, data: { language: "en" } });
    await removeLanguage(admin.id, zu.id);
    expect(await languageCodes()).not.toContain("zu");
  });
});

describe("home page events", () => {
  it("show approved books to qualifying readers while the event runs", async () => {
    const admin = await makeUser("ADMIN");
    const { book, editorUser, editor } = await makeBook();
    const other = await makeBook();
    const now = new Date();
    const ev = await createEvent(admin.id, { title: "Heroes' Day", startsAt: new Date(now.getTime() - DAY), endsAt: new Date(now.getTime() + DAY), visible: true, minAccountAgeDays: 30, minPurchases: 1 });
    await expect(proposeEventBook({ ...editorUser, editorProfile: editor }, ev.id, other.book.id)).rejects.toThrow(/own books/);
    const entry = await proposeEventBook({ ...editorUser, editorProfile: editor }, ev.id, book.id);
    expect(entry.status).toBe("PROPOSED");
    expect(await activeEventsFor(null)).toEqual([]);
    await reviewEventBook(admin.id, entry.id, true);

    const fresh = await makeUser();
    expect(await qualifies(ev, fresh)).toBe(false);
    const veteran = await db.user.update({ where: { id: (await makeUser()).id }, data: { createdAt: new Date(now.getTime() - 60 * DAY) } });
    expect(await qualifies(ev, veteran)).toBe(false); // no purchases yet
    await fund(veteran.id, 1000);
    await purchaseBook(veteran.id, other.book.id);
    const shown = await activeEventsFor(veteran);
    expect(shown.map((e) => [e.title, e.books.map((b) => b.code)])).toEqual([["Heroes' Day", [book.code]]]);
  });
});

describe("audio and video by the episode", () => {
  async function setup() {
    const made = await makeBook();
    await db.book.update({ where: { id: made.book.id }, data: { videoPriceCents: 1000, authorMediaDiscountPercent: 50 } });
    const items = await Promise.all([1, 2, 3].map((n) => db.mediaItem.create({ data: { bookId: made.book.id, kind: "VIDEO", number: n, title: `Ep ${n}`, url: `https://cdn.example.com/${n}.mp4`, priceCents: n === 3 ? null : 400 } })));
    return { ...made, items };
  }

  it("sells single episodes and takes them off the full package price", async () => {
    const { book, items } = await setup();
    const r = await makeUser();
    await fund(r.id, 2000);
    await purchaseMedia(r.id, book.id, "VIDEO", items[0].id);
    await expect(purchaseMedia(r.id, book.id, "VIDEO", items[0].id)).rejects.toThrow(/already own/);
    await expect(purchaseMedia(r.id, book.id, "VIDEO", items[2].id)).rejects.toThrow(/whole package/);
    expect(await mediaAccess(r, book.id, "VIDEO", items[0].id)).toBe(true);
    expect(await mediaAccess(r, book.id, "VIDEO", items[1].id)).toBe(false);
    const whole = await purchaseMedia(r.id, book.id, "VIDEO");
    expect(whole.amountCents).toBe(600);
    expect(await mediaAccess(r, book.id, "VIDEO", items[2].id)).toBe(true);
    expect((await db.wallet.findUniqueOrThrow({ where: { userId: r.id } })).balanceCents).toBe(1000);
  });

  it("lets the book's author watch at their discount instead of for free", async () => {
    const { book, items, authorUser } = await setup();
    expect(await mediaAccess(authorUser, book.id, "VIDEO", items[0].id)).toBe(false);
    await fund(authorUser.id, 1000);
    expect((await purchaseMedia(authorUser.id, book.id, "VIDEO", items[0].id)).amountCents).toBe(200);
    expect((await purchaseMedia(authorUser.id, book.id, "VIDEO")).amountCents).toBe(300);
  });

  it("only streams from public https hosts", () => {
    expect(safeRemoteMediaUrl("https://cdn.example.com/a.mp4")).toBe("https://cdn.example.com/a.mp4");
    for (const bad of ["http://cdn.example.com/a.mp4", "https://localhost/a", "https://127.0.0.1/a", "https://10.0.0.5/a", "https://192.168.1.2/a", "https://169.254.169.254/latest", "https://db/a", "https://[::1]/a", "https://u:p@cdn.example.com/a"]) {
      expect(safeRemoteMediaUrl(bad), bad).toBeNull();
    }
  });
});

describe("phones and apps", () => {
  it("speaks long chapters in short pieces", () => {
    const text = Array.from({ length: 60 }, (_, i) => `This is sentence number ${i + 1}, and it is quite ordinary.`).join(" ") + "\n\n" + "word ".repeat(200);
    const parts = speechChunks(text);
    expect(parts.length).toBeGreaterThan(10);
    expect(Math.max(...parts.map((p) => p.length))).toBeLessThanOrEqual(221);
    expect(parts.join(" ").replace(/\s+/g, " ").trim()).toBe(text.replace(/\s+/g, " ").trim());
    expect(speechChunks("**Bold** title.")).toEqual(["Bold title."]);
  });

  it("recognises the store apps", () => {
    expect(isStoreAppUserAgent("Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36 InkLucusApp")).toBe(true);
    expect(isStoreAppUserAgent("Mozilla/5.0 (iPhone) Safari/604.1")).toBe(false);
    expect(isStoreAppUserAgent(null)).toBe(false);
  });
});
