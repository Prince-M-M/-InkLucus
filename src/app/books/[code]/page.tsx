import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { languageNames } from "@/lib/languages";
import { AGE_LABEL, checkAge } from "@/lib/age";
import { can } from "@/lib/rbac";
import { readableChapters } from "@/lib/reading";
import { formatCents } from "@/lib/money";
import { ActionForm } from "@/components/ActionForm";
import { Cover } from "@/components/Cover";
import { Stars } from "@/components/Stars";
import { OfflineDownload } from "@/components/OfflineDownload";
import { Card, Field, Notice, Pill, btnCls, btnOutlineCls, inputCls } from "@/components/ui";
import { STORE_APP_NOTICE, inStoreApp } from "@/lib/app-mode";
import { buyAction, deleteReviewAction, reviewAction, toggleLikeAction, toggleWishlistAction } from "@/app/actions";

// Never select the ISBN here: it is internal only.
const bookSelect = {
  id: true, code: true, title: true, synopsis: true, coverUrl: true, language: true, genres: true, ageRating: true, status: true,
  lockChapter: true, wholeBookPriceCents: true, audioPriceCents: true, videoPriceCents: true, videoDiscountPercentForOwners: true,
  editorReview: true, editionGroup: true, publishedAt: true,
  penName: { select: { name: true, slug: true, author: { select: { userId: true } } } },
  editor: { select: { userId: true, user: { select: { displayName: true } } } },
  sections: { orderBy: { index: "asc" as const } },
  chapters: { orderBy: { number: "asc" as const }, select: { number: true, title: true, wordCount: true } },
  _count: { select: { likes: true, wishlist: true } },
} as const;

async function load(code: string) {
  return db.book.findUnique({ where: { code }, select: bookSelect });
}

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const book = await load((await params).code);
  if (!book || book.status !== "ON_SALE") return { title: "Book not found" };
  return { title: book.title, description: book.synopsis.slice(0, 160) };
}

export default async function BookPage({ params }: { params: Promise<{ code: string }> }) {
  const LANGUAGES = await languageNames();
  const { code } = await params;
  const user = await currentUser();
  const book = await load(code);
  if (!book || book.status !== "ON_SALE") notFound();

  const [owned, wished, liked, progress, reviews, ratingAgg, editions, media, myReview] = await Promise.all([
    user ? db.purchase.findMany({ where: { userId: user.id, bookId: book.id } }) : [],
    user ? db.wishlistItem.findUnique({ where: { userId_bookId: { userId: user.id, bookId: book.id } } }) : null,
    user ? db.bookLike.findUnique({ where: { userId_bookId: { userId: user.id, bookId: book.id } } }) : null,
    user ? db.readingProgress.findUnique({ where: { userId_bookId: { userId: user.id, bookId: book.id } } }) : null,
    db.review.findMany({ where: { bookId: book.id }, orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { displayName: true } } } }),
    db.review.aggregate({ where: { bookId: book.id }, _avg: { rating: true }, _count: { _all: true } }),
    book.editionGroup ? db.book.findMany({ where: { editionGroup: book.editionGroup, status: "ON_SALE", id: { not: book.id } }, select: { code: true, language: true, title: true } }) : [],
    db.mediaItem.findMany({ where: { bookId: book.id }, select: { kind: true, priceCents: true } }),
    user ? db.review.findUnique({ where: { userId_bookId: { userId: user.id, bookId: book.id } } }) : null,
  ]);

  const app = await inStoreApp();
  const text = owned.filter((p) => p.format === "TEXT");
  const ownsAll = text.some((p) => p.sectionId === null);
  const ownedSections = new Set(text.map((p) => p.sectionId));
  const hasAudio = media.some((m) => m.kind === "AUDIO") && (book.audioPriceCents != null || media.some((m) => m.kind === "AUDIO" && m.priceCents != null));
  const hasVideo = media.some((m) => m.kind === "VIDEO") && (book.videoPriceCents != null || media.some((m) => m.kind === "VIDEO" && m.priceCents != null));
  const isAuthor = !!user && user.id === book.penName?.author.userId;
  const age = checkAge(book.ageRating, user);
  const ageOk = age.ok || isAuthor || user?.role === "ADMIN" || user?.id === book.editor?.userId;
  const startAt = progress?.lastChapter ?? 1;
  const canReview = !!user && can(user, "engage:comment") && !!progress && !isAuthor;

  // Chapters this reader can open right now, for offline saving.
  const offlineUrls = user && ageOk ? (await readableChapters(user, book.id)).map((n) => `/books/${book.code}/${n}`) : [];

  const words = book.chapters.reduce((a, c) => a + c.wordCount, 0);
  const minutes = Math.max(1, Math.round(words / 230));
  const paidAlready = text.reduce((a, p) => a + p.amountCents, 0);
  const wholePrice = book.wholeBookPriceCents != null ? Math.max(0, book.wholeBookPriceCents - paidAlready) : null;
  const sectionTitle = "font-display text-2xl font-semibold tracking-tight";

  return (
    <div className="space-y-12">
      {/* Header */}
      <section className="relative left-1/2 -mt-8 w-screen -translate-x-1/2 overflow-hidden border-b border-stone-200 bg-gradient-to-b from-stone-100 to-stone-50 px-4 py-10 sm:-mt-10 sm:px-6 sm:py-14 dark:border-stone-800 dark:from-stone-900 dark:to-stone-950">
        {book.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.coverUrl} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-[0.12] blur-3xl dark:opacity-20" />
        )}
        <div className="relative mx-auto grid max-w-[77rem] gap-8 md:grid-cols-[260px_1fr] lg:gap-14">
          <Cover url={book.coverUrl} title={book.title} author={book.penName?.name} className="mx-auto w-48 sm:w-56 md:mx-0 md:w-full" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="dark">{LANGUAGES[book.language] ?? book.language}</Pill>
              {book.ageRating !== "ALL" && <Pill tone="gold">{AGE_LABEL[book.ageRating]}</Pill>}
              {book.genres.map((g) => <Link key={g} href={`/browse?genre=${encodeURIComponent(g)}`}><Pill>{g}</Pill></Link>)}
            </div>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{book.title}</h1>
            {book.penName && <p className="mt-2 text-lg text-stone-600 dark:text-stone-300">by <Link href={`/pen/${book.penName.slug}`} className="font-medium text-stone-900 underline decoration-gold-400 decoration-2 underline-offset-4 hover:text-gold-700 dark:text-white">{book.penName.name}</Link></p>}
            <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-600 dark:text-stone-300">
              {ratingAgg._count._all > 0 && <div className="flex items-center gap-1.5"><Stars value={ratingAgg._avg.rating ?? 0} /><dd>{(ratingAgg._avg.rating ?? 0).toFixed(1)} <span className="text-stone-500">({ratingAgg._count._all})</span></dd></div>}
              <div><dt className="sr-only">Chapters</dt><dd>{book.chapters.length} chapters</dd></div>
              <div><dt className="sr-only">Reading time</dt><dd>≈ {minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 6) / 10} h`} read</dd></div>
              <div><dd>{book._count.likes} likes</dd></div>
              <div><dd>on {book._count.wishlist} wishlists</dd></div>
            </dl>
            {editions.length > 0 && (
              <p className="mt-3 text-sm">Also available in: {editions.map((e, i) => <span key={e.code}>{i > 0 && ", "}<Link href={`/books/${e.code}`} className="font-medium underline decoration-gold-400 underline-offset-2">{LANGUAGES[e.language] ?? e.language}</Link></span>)}</p>
            )}

            {!ageOk && !age.ok && (
              <div className="mt-5 max-w-xl"><Notice tone="warn">
                This book is for readers aged {age.minAge}+.{" "}
                {age.reason === "LOGIN_REQUIRED" && <><Link href={`/login?next=/books/${book.code}`} className="font-semibold underline">Log in</Link> to read it.</>}
                {age.reason === "DOB_REQUIRED" && <>Add your date of birth in <Link href="/settings" className="font-semibold underline">Settings</Link> to read it.</>}
              </Notice></div>
            )}

            <div className="mt-7 flex flex-wrap gap-3">
              {ageOk && <Link href={`/books/${book.code}/${startAt}`} className={`${btnCls} px-7`}>{progress ? `Continue (ch. ${startAt})` : "Read"}</Link>}
              {hasAudio && ageOk && <Link href={`/books/${book.code}/listen`} className={btnOutlineCls}>🎧 Listen</Link>}
              {hasVideo && ageOk && <Link href={`/books/${book.code}/watch`} className={btnOutlineCls}>▶ Watch</Link>}
              {user && (
                <>
                  <form action={toggleWishlistAction}><input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="code" value={book.code} />
                    <button className={btnOutlineCls}>{wished ? "♥ On wishlist" : "♡ Wishlist"}</button></form>
                  {can(user, "engage:comment") && !isAuthor && (
                    <form action={toggleLikeAction}><input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="code" value={book.code} />
                      <button className={btnOutlineCls}>{liked ? "★ Liked" : "☆ Like"}</button></form>
                  )}
                </>
              )}
            </div>
            {offlineUrls.length > 0 && <div className="mt-4"><OfflineDownload urls={offlineUrls} bookCode={book.code} /></div>}
          </div>
        </div>
      </section>

      <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-10">
          <section>
            <h2 className={sectionTitle}>About this book</h2>
            <p className="mt-3 max-w-3xl whitespace-pre-line font-serif text-lg leading-relaxed text-stone-700 dark:text-stone-300">{book.synopsis}</p>
          </section>

          {book.editorReview && (
            <figure className="rounded-xl border-l-4 border-gold-500 bg-gold-50/60 px-6 py-5 dark:bg-gold-500/5">
              <blockquote className="font-display text-lg italic leading-relaxed">“{book.editorReview}”</blockquote>
              <figcaption className="mt-3 text-xs font-semibold uppercase tracking-[0.16em] text-gold-700 dark:text-gold-400">Editor&apos;s review · {book.editor?.user.displayName}</figcaption>
            </figure>
          )}

          <section>
            <h2 className={sectionTitle}>Chapters ({book.chapters.length})</h2>
            <ol className="mt-4 max-h-[32rem] divide-y divide-stone-200 overflow-y-auto rounded-xl border border-stone-200 bg-surface dark:divide-stone-800 dark:border-stone-800">
              {book.chapters.map((c) => {
                const locked = !!book.lockChapter && c.number >= book.lockChapter && !ownsAll && !isAuthor;
                return (
                  <li key={c.number}>
                    <Link href={`/books/${book.code}/${c.number}`} className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-stone-50 dark:hover:bg-stone-800/60">
                      <span className="flex min-w-0 items-baseline gap-3"><span className="w-7 shrink-0 text-right font-display text-sm text-stone-400">{c.number}</span><span className="truncate">{c.title}</span></span>
                      {locked ? <span className="shrink-0 text-xs text-stone-500" aria-label="Paid chapter">🔒</span>
                        : book.lockChapter && c.number < book.lockChapter ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">Free</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h2 className={sectionTitle}>Reviews</h2>
              {ratingAgg._count._all > 0 && <p className="text-sm text-stone-500"><Stars value={ratingAgg._avg.rating ?? 0} /> {(ratingAgg._avg.rating ?? 0).toFixed(1)} average from {ratingAgg._count._all}</p>}
            </div>
            {canReview && (
              <Card title={myReview ? "Your review" : "Write a review"}>
                <ActionForm action={reviewAction} submitLabel={myReview ? "Update review" : "Post review"}>
                  <input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="code" value={book.code} />
                  <fieldset className="flex flex-wrap gap-2 text-sm"><legend className="mb-2 font-medium">Rating</legend>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="flex cursor-pointer items-center gap-1 rounded-full border border-stone-200 px-3 py-1 has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50 dark:border-stone-700 dark:has-[:checked]:bg-gold-500/10">
                        <input type="radio" name="rating" value={n} required defaultChecked={myReview?.rating === n} className="accent-gold-500" /> {n}★
                      </label>
                    ))}
                  </fieldset>
                  <Field label="Review (optional)"><textarea name="body" rows={3} maxLength={5000} defaultValue={myReview?.body} className={inputCls} /></Field>
                </ActionForm>
              </Card>
            )}
            {user && !progress && !isAuthor && <p className="text-sm text-stone-500">Start reading to leave a review.</p>}
            {reviews.length === 0 ? <p className="text-sm text-stone-500">No reviews yet. Be the first.</p> : (
              <ul className="space-y-3">{reviews.map((r) => (
                <li key={r.id} className="rounded-xl border border-stone-200 bg-surface p-4 dark:border-stone-800">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-900 text-xs font-semibold text-gold-300 dark:bg-stone-700">{r.user.displayName.slice(0, 1).toUpperCase()}</span>
                    <b>{r.user.displayName}</b><Stars value={r.rating} /><span className="text-stone-500">{r.createdAt.toLocaleDateString()}</span>
                  </div>
                  {r.body && <p className="mt-2 whitespace-pre-line leading-relaxed">{r.body}</p>}
                  {user && (user.id === r.userId || user.role === "ADMIN" || user.id === book.editor?.userId) && (
                    <form action={deleteReviewAction} className="mt-2"><input type="hidden" name="reviewId" value={r.id} /><input type="hidden" name="code" value={book.code} /><button className="text-xs text-stone-500 underline">Delete</button></form>
                  )}
                </li>
              ))}</ul>
            )}
          </section>
        </div>

        {/* Purchase panel */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <section className="shadow-soft rounded-xl border border-stone-200 bg-surface p-6 dark:border-stone-800">
            <h2 className="font-display text-xl font-semibold">Buy</h2>
            {book.lockChapter && book.lockChapter > 1 && <p className="mt-1 text-sm text-stone-500">Chapters 1–{book.lockChapter - 1} are free.</p>}
            <div className="mt-4">
              {isAuthor ? <p className="text-sm text-stone-500">This is your book. You can read all of it for free.</p>
                : ownsAll ? <p className="font-medium text-emerald-700 dark:text-emerald-400">You own this book, including future chapters.</p>
                : app ? <p className="text-sm text-stone-500">{STORE_APP_NOTICE}</p>
                : !user ? <p className="text-sm"><Link href={`/login?next=/books/${book.code}`} className="font-semibold underline">Log in</Link> to buy.</p>
                : !ageOk ? null
                : (
                  <div className="flex flex-col gap-3">
                    {wholePrice != null && (
                      <ActionForm action={buyAction} submitLabel={`Whole book: ${formatCents(wholePrice)}${paidAlready ? " (after sections you own)" : ""}`} className="flex flex-col gap-1">
                        <input type="hidden" name="bookId" value={book.id} />
                      </ActionForm>
                    )}
                    {book.sections.map((s) => ownedSections.has(s.id) ? (
                      <span key={s.id} className="rounded-lg border border-emerald-600/40 bg-emerald-50 px-4 py-2.5 text-center text-sm font-medium text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">✓ Owned: ch. {s.firstChapter}–{s.lastChapter}</span>
                    ) : (
                      <ActionForm key={s.id} action={buyAction} submitLabel={`Ch. ${s.firstChapter}–${s.lastChapter}: ${formatCents(s.priceCents)}`} className="flex flex-col gap-1">
                        <input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="sectionId" value={s.id} />
                      </ActionForm>
                    ))}
                  </div>
                )}
            </div>
            {user && !app && <p className="mt-4 border-t border-stone-200 pt-4 text-xs text-stone-500 dark:border-stone-800">Purchases are paid from your wallet. <Link href="/dashboard?tab=wallet" className="font-semibold text-gold-700 underline dark:text-gold-400">Top up</Link></p>}
          </section>
        </aside>
      </div>
    </div>
  );
}
