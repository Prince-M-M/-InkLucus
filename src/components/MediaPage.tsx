import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { mediaDiscountPercent } from "@/lib/wallet";
import { MediaPlayer } from "./MediaPlayer";
import { STORE_APP_NOTICE, inStoreApp } from "@/lib/app-mode";
import { checkAge } from "@/lib/age";
import { formatCents } from "@/lib/money";
import { ActionForm } from "./ActionForm";
import { Card, Notice } from "./ui";
import { buyMediaAction } from "@/app/actions";

/** Shared page for the audiobook ("Listen") and video ("Watch") editions of a book. */
export async function MediaPage({ code, kind }: { code: string; kind: "AUDIO" | "VIDEO" }) {
  const user = await currentUser();
  const book = await db.book.findUnique({
    where: { code },
    select: {
      id: true, code: true, title: true, status: true, ageRating: true, audioPriceCents: true, videoPriceCents: true,
      videoDiscountPercentForOwners: true, authorMediaDiscountPercent: true, editor: { select: { userId: true } },
      penName: { select: { author: { select: { userId: true } } } },
      media: { where: { kind }, orderBy: { number: "asc" }, select: { id: true, number: true, title: true, priceCents: true } },
    },
  });
  const base = kind === "AUDIO" ? book?.audioPriceCents : book?.videoPriceCents;
  if (!book || book.status !== "ON_SALE" || book.media.length === 0 || (base == null && book.media.every((m) => m.priceCents == null))) notFound();

  const freeAccess = !!user && user.status !== "BLOCKED" && (user.role === "ADMIN" || user.id === book.editor?.userId);
  const owned = user ? await db.purchase.findMany({ where: { userId: user.id, bookId: book.id, format: kind }, select: { mediaItemId: true, amountCents: true } }) : [];
  const age = checkAge(book.ageRating, user);
  const ownsAll = freeAccess || (age.ok && owned.some((p) => p.mediaItemId == null));
  const ownsItem = (id: string) => ownsAll || (age.ok && owned.some((p) => p.mediaItemId === id));
  const discount = user ? await mediaDiscountPercent(db, user.id, book, kind) : 0;
  const isAuthor = !!user && user.id === book.penName?.author.userId;
  const discounted = (cents: number) => Math.round((cents * (100 - discount)) / 100);
  const spent = owned.reduce((sum, p) => sum + p.amountCents, 0);
  const wholePrice = base != null ? Math.max(0, discounted(base) - spent) : null;
  const label = kind === "AUDIO" ? "Audiobook" : "Video";
  const unit = kind === "AUDIO" ? "track" : "episode";
  const app = await inStoreApp();
  const canBuy = !!user && age.ok && !app;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={`/books/${book.code}`} className="text-sm underline">← {book.title}</Link>
      <h1 className="text-2xl font-bold">{label}: {book.title}</h1>
      {!ownsAll && (
        <Card title={`Unlock the ${label.toLowerCase()}`}>
          <p className="mb-3 text-sm">{book.media.length} {unit}s{kind === "AUDIO" ? ", professionally narrated." : ", with dubbing and subtitles where available."} Buy everything, or just the {unit}s you want.</p>
          {isAuthor && book.authorMediaDiscountPercent > 0 && <p className="mb-3 text-sm text-green-700">As the author, you get {book.authorMediaDiscountPercent}% off.</p>}
          {!isAuthor && kind === "VIDEO" && book.videoDiscountPercentForOwners > 0 && (
            <p className="mb-3 text-sm text-green-700">{discount > 0 ? `Your ${discount}% book-owner discount is applied.` : `Own the whole book? You get ${book.videoDiscountPercentForOwners}% off.`}</p>
          )}
          {spent > 0 && wholePrice != null && <p className="mb-3 text-sm">What you paid for single {unit}s is taken off the full price.</p>}
          {app ? <p className="text-sm text-stone-500">{STORE_APP_NOTICE}</p>
            : !user ? <p className="text-sm"><Link href={`/login?next=/books/${book.code}/${kind === "AUDIO" ? "listen" : "watch"}`} className="underline">Log in</Link> to buy.</p>
            : !age.ok ? <Notice tone="warn">This book is for readers aged {age.minAge}+.</Notice>
            : wholePrice != null && (
              <ActionForm action={buyMediaAction} submitLabel={`Buy all ${book.media.length} ${unit}s: ${formatCents(wholePrice)}`}>
                <input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="kind" value={kind} />
              </ActionForm>
            )}
        </Card>
      )}
      <ol className="space-y-4">
        {book.media.map((m) => (
          <li key={m.id} className="rounded-lg border border-stone-200 p-4 dark:border-stone-800">
            <p className="mb-2 font-medium">{m.number}. {m.title}</p>
            {ownsItem(m.id) ? (
              <MediaPlayer src={`/api/media/${m.id}`} kind={kind} title={`${m.number}. ${m.title}`} />
            ) : canBuy && m.priceCents != null ? (
              <ActionForm action={buyMediaAction} submitLabel={`Buy this ${unit}: ${formatCents(discounted(m.priceCents))}`}>
                <input type="hidden" name="bookId" value={book.id} /><input type="hidden" name="kind" value={kind} /><input type="hidden" name="mediaItemId" value={m.id} />
              </ActionForm>
            ) : <p className="text-sm text-stone-500">🔒 Locked{m.priceCents == null ? " (part of the full package)" : ""}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
