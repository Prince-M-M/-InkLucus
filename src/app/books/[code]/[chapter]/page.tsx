import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { chapterAccess, recordRead } from "@/lib/reading";
import { can } from "@/lib/rbac";
import { ReadAloud } from "@/components/ReadAloud";
import { ReportButton } from "@/components/ReportButton";
import { ActionForm } from "@/components/ActionForm";
import { btnCls, inputCls } from "@/components/ui";
import { ChapterText } from "@/components/ChapterText";
import { deleteCommentAction, postCommentAction } from "@/app/actions";

type Params = { params: Promise<{ code: string; chapter: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { code, chapter } = await params;
  const book = await db.book.findUnique({ where: { code }, select: { title: true, status: true } });
  return { title: book?.status === "ON_SALE" ? `${book.title}, chapter ${chapter}` : "Not found", robots: { index: false } };
}

export default async function ChapterPage({ params }: Params) {
  const { code, chapter } = await params;
  const number = Number(chapter);
  if (!Number.isInteger(number) || number < 1) notFound();
  const user = await currentUser();

  const book = await db.book.findUnique({
    where: { code },
    select: { id: true, code: true, title: true, status: true, language: true, genres: true, coverUrl: true, penName: { select: { name: true, slug: true } }, editor: { select: { userId: true } }, chapters: { orderBy: { number: "asc" }, select: { number: true, title: true } }, _count: { select: { chapters: true } } },
  });
  if (!book || book.status !== "ON_SALE") notFound();
  const ch = await db.chapter.findUnique({ where: { bookId_number: { bookId: book.id, number } }, select: { id: true, number: true, title: true, content: true, wordCount: true } });
  if (!ch) notFound();

  const access = await chapterAccess(user, book.id, number);
  if (access.allowed && user) await recordRead(user.id, book.id, ch.id, number);

  const comments = access.allowed
    ? await db.comment.findMany({
        where: { chapterId: ch.id, parentId: null },
        orderBy: { createdAt: "asc" },
        take: 200,
        include: { user: { select: { displayName: true } }, replies: { orderBy: { createdAt: "asc" }, include: { user: { select: { displayName: true } } } } },
      })
    : [];
  const path = `/books/${book.code}/${number}`;
  const canComment = !!user && can(user, "engage:comment");
  const canModerate = (userId: string) => !!user && (user.id === userId || user.role === "ADMIN" || user.id === book.editor?.userId);

  type C = { id: string; userId: string; body: string; asPenNameId: string | null; createdAt: Date; user: { displayName: string } };
  const CommentBody = ({ c, reply }: { c: C; reply?: boolean }) => (
    <div>
      <p className="text-sm">
        {c.asPenNameId ? <><b>{book.penName?.name}</b> <span className="ml-1 rounded-full bg-gold-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-stone-950">Author</span></> : <b>{c.user.displayName}</b>}
        <span className="ml-2 text-xs text-stone-500">{c.createdAt.toLocaleDateString()}</span>
      </p>
      <p className="whitespace-pre-line">{c.body}</p>
      <div className="mt-1 flex flex-wrap items-start gap-4">
        {canComment && !reply && (
          <details className="text-xs text-stone-500">
            <summary className="cursor-pointer select-none">Reply</summary>
            <ActionForm action={postCommentAction} submitLabel="Reply" className="mt-2 flex max-w-md flex-col gap-2">
              <input type="hidden" name="chapterId" value={ch.id} /><input type="hidden" name="parentId" value={c.id} /><input type="hidden" name="path" value={path} />
              <textarea name="body" required rows={2} maxLength={4000} className={`${inputCls} text-sm`} />
            </ActionForm>
          </details>
        )}
        {user && user.id !== c.userId && <ReportButton targetId={c.userId} commentId={c.id} />}
        {canModerate(c.userId) && c.body !== "[deleted]" && (
          <form action={deleteCommentAction}><input type="hidden" name="commentId" value={c.id} /><input type="hidden" name="path" value={path} /><button className="text-xs text-stone-500 underline">Delete</button></form>
        )}
      </div>
    </div>
  );

  const poetry = book.genres.includes("Poetry");
  const navBtn = "inline-flex items-center gap-2 rounded-lg border border-stone-200 bg-surface px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:border-stone-400 dark:border-stone-700";

  return (
    <article className="mx-auto max-w-[44rem]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 text-sm dark:border-stone-800">
        <Link href={`/books/${book.code}`} className="flex min-w-0 items-center gap-3">
          {book.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={book.coverUrl} alt="" className="h-12 w-8 rounded object-cover shadow" />
          )}
          <span className="min-w-0"><span className="block truncate font-display font-semibold">{book.title}</span>{book.penName && <span className="block truncate text-xs text-stone-500">{book.penName.name}</span>}</span>
        </Link>
        <details data-autoclose className="relative">
          <summary className="cursor-pointer list-none rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium dark:border-stone-700 [&::-webkit-details-marker]:hidden">{poetry ? "Poem" : "Chapter"} {number} of {book._count.chapters} ▾</summary>
          <ol className="shadow-book absolute right-0 z-30 mt-2 max-h-80 w-72 overflow-y-auto rounded-xl border border-stone-200 bg-surface py-2 dark:border-stone-700">
            {book.chapters.map((c) => (
              <li key={c.number}><Link href={`/books/${book.code}/${c.number}`} className={`flex gap-3 px-4 py-1.5 text-sm hover:bg-stone-50 dark:hover:bg-stone-800 ${c.number === number ? "font-semibold text-gold-700 dark:text-gold-400" : ""}`}><span className="w-6 text-right text-stone-400">{c.number}</span><span className="truncate">{c.title}</span></Link></li>
            ))}
          </ol>
        </details>
      </div>

      <header className="py-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold-600 dark:text-gold-400">{poetry ? "Poem" : "Chapter"} {ch.number}</p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{ch.title}</h1>
        {access.allowed && <p className="mt-3 text-xs text-stone-500">{Math.max(1, Math.round(ch.wordCount / 230))} min read</p>}
      </header>

      {access.allowed ? (
        <>
          <div className="mb-8 flex justify-center"><ReadAloud text={ch.content.replace(/\*+/g, "")} lang={book.language} /></div>
          <ChapterText content={ch.content} poetry={poetry} />
        </>
      ) : (
        <div className="shadow-soft my-6 rounded-2xl border border-stone-200 bg-surface p-8 text-center dark:border-stone-800">
          <div aria-hidden className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-gold-100 text-xl dark:bg-gold-500/15">🔒</div>
          {access.reason === "LOGIN_REQUIRED" && <><p className="font-display text-xl font-semibold">This chapter is for members.</p><p className="mt-2 text-sm text-stone-500">Create a free account or log in to keep reading.</p><Link href={`/login?next=${path}`} className={`mt-5 ${btnCls}`}>Log in to continue</Link></>}
          {access.reason === "PURCHASE_REQUIRED" && <><p className="font-display text-xl font-semibold">This chapter is locked.</p><p className="mt-2 text-sm text-stone-500">Unlock the rest of the story by buying the book or this section.</p><Link href={`/books/${book.code}`} className={`mt-5 ${btnCls}`}>Buy the book or this section to continue</Link></>}
          {access.reason === "AGE_LOGIN" && <><p className="font-display text-xl font-semibold">This book is for readers aged {access.minAge}+.</p><Link href={`/login?next=${path}`} className={`mt-5 ${btnCls}`}>Log in to continue</Link></>}
          {access.reason === "DOB_REQUIRED" && <><p className="font-display text-xl font-semibold">This book is for readers aged {access.minAge}+.</p><Link href="/settings" className={`mt-5 ${btnCls}`}>Add your date of birth in Settings</Link></>}
          {access.reason === "TOO_YOUNG" && <p className="font-display text-xl font-semibold">This book is for readers aged {access.minAge}+.</p>}
        </div>
      )}

      <nav className="my-12 flex items-center justify-between gap-3 border-t border-stone-200 pt-8 dark:border-stone-800" aria-label="Chapters">
        {number > 1 ? <Link href={`/books/${code}/${number - 1}`} className={navBtn}>← Previous</Link> : <span />}
        {number < book._count.chapters ? <Link href={`/books/${code}/${number + 1}`} className={navBtn}>Next →</Link> : <Link href={`/books/${code}`} className={navBtn}>Back to book</Link>}
      </nav>

      {access.allowed && (
        <section className="rounded-2xl border border-stone-200 bg-surface p-6 dark:border-stone-800">
          <h2 className="mb-5 font-display text-xl font-semibold">Comments ({comments.reduce((a, c) => a + 1 + c.replies.length, 0)})</h2>
          <ul className="space-y-6">
            {comments.map((c) => (
              <li key={c.id}>
                <CommentBody c={c} />
                {c.replies.length > 0 && <ul className="ml-4 mt-4 space-y-4 border-l-2 border-gold-200 pl-4 dark:border-stone-700">{c.replies.map((r) => <li key={r.id}><CommentBody c={r} reply /></li>)}</ul>}
              </li>
            ))}
          </ul>
          {canComment ? (
            <ActionForm action={postCommentAction} submitLabel="Post" className="mt-6 flex flex-col items-start gap-3">
              <input type="hidden" name="chapterId" value={ch.id} /><input type="hidden" name="path" value={path} />
              <textarea name="body" required rows={3} maxLength={4000} placeholder="Write a comment…" className={inputCls} />
            </ActionForm>
          ) : user ? <p className="mt-6 text-sm text-stone-500">Your account can&apos;t comment right now.</p>
            : <p className="mt-6 text-sm"><Link href={`/login?next=${path}`} className="font-semibold underline">Log in</Link> to comment.</p>}
        </section>
      )}
    </article>
  );
}
