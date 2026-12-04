import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { codeForSlug, importBooks, loadBookFiles } from "@/lib/import-books";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);
afterAll(() => db.$disconnect());

const dir = path.join(__dirname, "..", "content", "books");

describe("book import", () => {
  it("loads the four manuscripts with chapters, covers and metadata", async () => {
    const books = await loadBookFiles(dir);
    expect(books.map((b) => b.slug).sort()).toEqual(["my-poem-collection", "power-play-for-the-crown-on-her-head", "prey-gladly", "splintered-realities-i-will-die"]);
    const poems = books.find((b) => b.slug === "my-poem-collection")!;
    expect(poems.chapters).toHaveLength(17);
    expect(poems.chapters[0]).toMatchObject({ title: "Yearning" });
    expect(poems.chapters[0].content.split("\n\n").length).toBeGreaterThan(3); // stanzas kept
    for (const b of books) {
      expect(b.chapters.length).toBeGreaterThan(1);
      expect(b.lockChapter).toBeLessThanOrEqual(b.chapters.length);
      for (const c of b.chapters) expect(c.content.length).toBeGreaterThan(100);
    }
  });

  it("publishes them under the author's pen name, idempotently", async () => {
    const admin = await makeUser("ADMIN");
    const books = await loadBookFiles(dir);
    const log: string[] = [];
    const first = await importBooks(books, { authorEmail: "Anotida@Example.com", log: (m) => log.push(m) });
    expect(first.every((r) => r.status === "created")).toBe(true);
    const author = await db.user.findUniqueOrThrow({ where: { email: "anotida@example.com" }, include: { authorProfile: { include: { penNames: true } } } });
    expect(author.role).toBe("AUTHOR");
    expect(author.authorProfile?.internalCode).toMatch(/^AA0000-\d{6}$/);
    expect(author.authorProfile?.penNames.map((p) => p.name)).toEqual(["Anotida Mandemwa"]);

    const prey = await db.book.findUniqueOrThrow({ where: { code: codeForSlug("prey-gladly") }, include: { chapters: true, contracts: true } });
    expect(prey).toMatchObject({ status: "ON_SALE", ageRating: "MATURE_16", lockChapter: 2, coverUrl: "/covers/prey-gladly.jpg", editorId: (await db.editorProfile.findUniqueOrThrow({ where: { userId: admin.id } })).id });
    expect(prey.chapters).toHaveLength(2);
    expect(prey.contracts[0].royaltyPercent).toBe(50);

    const again = await importBooks(books, { authorEmail: "anotida@example.com" });
    expect(again.every((r) => r.status === "skipped")).toBe(true);
    expect(await db.book.count()).toBe(4);
    const refreshed = await importBooks(books, { authorEmail: "anotida@example.com", refreshText: true });
    expect(refreshed.every((r) => r.status === "refreshed")).toBe(true);
    expect(await db.chapter.count()).toBe(books.reduce((a, b) => a + b.chapters.length, 0));
  });

  it("converts an existing reader into the author and refuses staff accounts", async () => {
    await makeUser("ADMIN");
    const reader = await makeUser("READER", { email: "writer@x.com" });
    await importBooks(await loadBookFiles(dir), { authorEmail: "writer@x.com" });
    expect((await db.user.findUniqueOrThrow({ where: { id: reader.id } })).role).toBe("AUTHOR");
    await makeUser("ACCOUNTING", { email: "acct@x.com" });
    await expect(importBooks(await loadBookFiles(dir), { authorEmail: "acct@x.com" })).rejects.toThrow(/ACCOUNTING/);
  });

  it("needs an admin or editor to manage the books", async () => {
    await expect(importBooks(await loadBookFiles(dir), { authorEmail: "a@x.com" })).rejects.toThrow(/admin account first/);
  });
});
