import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookGrid } from "@/components/BookCard";
import { db } from "@/lib/db";
import { bookCardSelect } from "@/lib/catalog";

async function load(slug: string) {
  return db.penName.findUnique({ where: { slug }, include: { books: { where: { status: "ON_SALE" }, orderBy: { publishedAt: "desc" }, select: bookCardSelect } } });
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const pen = await load((await params).slug);
  return { title: pen?.name ?? "Author not found" };
}

export default async function PenNamePage({ params }: { params: Promise<{ slug: string }> }) {
  const pen = await load((await params).slug);
  if (!pen) notFound();
  return (
    <div className="space-y-10">
      <header className="flex flex-col items-center gap-4 border-b border-stone-200 pb-10 text-center dark:border-stone-800">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-stone-900 font-display text-3xl text-gold-300 shadow-book dark:bg-stone-800">{pen.name.slice(0, 1)}</span>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-600 dark:text-gold-400">Author</p>
        <h1 className="font-display text-4xl font-semibold tracking-tight">{pen.name}</h1>
        {pen.bio && <p className="max-w-2xl text-stone-600 dark:text-stone-300">{pen.bio}</p>}
        <p className="text-sm text-stone-500">{pen.books.length} {pen.books.length === 1 ? "book" : "books"} on InkLucus</p>
      </header>
      <BookGrid books={pen.books} />
    </div>
  );
}
