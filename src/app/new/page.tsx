import { BookGrid } from "@/components/BookCard";
import { PageHeader } from "@/components/ui";
import { newBooks } from "@/lib/catalog";
import { NEW_BOOK_WINDOW_DAYS } from "@/lib/submissions";

export const metadata = { title: "New releases" };
export const dynamic = "force-dynamic";

export default async function NewBooks() {
  const books = await newBooks(120);
  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Fresh off the press" title="New books" subtitle={`Published in the last ${NEW_BOOK_WINDOW_DAYS} days.`} />
      {books.length === 0 ? <p className="text-stone-500">No new books right now.</p> : <BookGrid books={books} />}
    </div>
  );
}
