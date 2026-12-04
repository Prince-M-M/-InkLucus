/**
 * Imports the books in content/books/ as published titles.
 *
 *   node scripts/import-books.cjs --author-email author@example.com [--author-name "Name"] [--editor-email ed@x.com] [--royalty 50] [--refresh-text]
 *
 * Safe to run more than once: books that already exist are skipped (or their text refreshed with --refresh-text).
 */
import path from "node:path";
import { importBooks, loadBookFiles } from "../src/lib/import-books";
import { db } from "../src/lib/db";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const dir = path.resolve(process.cwd(), "content/books");
  const books = await loadBookFiles(dir);
  console.log(`Found ${books.length} books in ${dir}`);
  await importBooks(books, {
    authorEmail: arg("author-email") ?? "",
    authorName: arg("author-name"),
    editorEmail: arg("editor-email"),
    royaltyPercent: arg("royalty") ? Number(arg("royalty")) : undefined,
    refreshText: process.argv.includes("--refresh-text"),
    log: (m) => console.log(m),
  });
}

main()
  .catch((e) => {
    console.error("Error:", e.message ?? e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
