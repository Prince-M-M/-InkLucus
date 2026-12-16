import Link from "next/link";
import { db } from "@/lib/db";
import { requireEditor } from "@/lib/guards";
import { listPool } from "@/lib/submissions";
import { languageNames } from "@/lib/languages";
import { listGenres } from "@/lib/genres";
import { ActionForm } from "@/components/ActionForm";
import { Card, Field, Notice, StatusBadge, btnOutlineCls, inputCls } from "@/components/ui";
import { addPenNameAction, approveBankAction, claimAction, promoteReaderAction, proposeEventBookAction, proposeSlotAction, transferAuthorAction, transferPenAction, unlockBankAction, withdrawProposalAction } from "./actions";
import { LIST_LABELS, schedulablePeriods } from "@/lib/homepage";
import { salesStats } from "@/lib/stats";
import { reportPeriod } from "@/lib/periods";
import { PeriodPicker } from "@/components/PeriodPicker";
import { SalesStatsView } from "@/components/SalesStatsView";

const TABS = [
  ["pool", "Submission pool"],
  ["reviewing", "Reviewing"],
  ["books", "My books"],
  ["authors", "My authors"],
  ["homepage", "Homepage"],
  ["stats", "Statistics"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function EditorDashboard({ searchParams }: { searchParams: Promise<{ tab?: string; genre?: string; language?: string; error?: string; period?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "pool") as Tab;
  const { user, editor } = await requireEditor();

  const [poolCount, reviewingCount] = await Promise.all([
    db.book.count({ where: { status: "IN_POOL" } }),
    db.book.count({ where: { status: "UNDER_REVIEW", reviewingEditorId: editor.id } }),
  ]);
  const counts: Partial<Record<Tab, number>> = { pool: poolCount, reviewing: reviewingCount };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Editor dashboard</h1>
        <p className="text-sm text-stone-500">{user.displayName}{editor.genres.length > 0 && <> · {editor.genres.join(", ")}</>}</p>
      </header>
      {sp.error === "claimed" && <Notice tone="warn">Another editor claimed that book first.</Notice>}
      <nav className="flex flex-wrap gap-1 border-b border-stone-200 dark:border-stone-800">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/editor?tab=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? "border-stone-900 font-semibold dark:border-stone-100" : "border-transparent text-stone-500"}`}>
            {label}{counts[k] ? ` (${counts[k]})` : ""}
          </Link>
        ))}
      </nav>
      {tab === "pool" && <Pool genre={sp.genre} language={sp.language} />}
      {tab === "reviewing" && <Reviewing editorId={editor.id} />}
      {tab === "books" && <MyBooks editorId={editor.id} />}
      {tab === "authors" && <MyAuthors editorId={editor.id} isAdmin={user.role === "ADMIN"} />}
      {tab === "homepage" && <HomepageProposals editorId={editor.id} />}
      {tab === "stats" && <EditorStats editorId={editor.id} period={sp.period} />}
    </div>
  );
}

async function Pool({ genre, language }: { genre?: string; language?: string }) {
  const LANGUAGES = await languageNames();
  const books = await listPool({ genre, language });
  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2">
        <input type="hidden" name="tab" value="pool" />
        <select name="genre" defaultValue={genre ?? ""} className="rounded-md border border-stone-300 bg-transparent px-2 py-1.5 text-sm dark:border-stone-700">
          <option value="">All genres</option>{(await listGenres()).map((g) => <option key={g}>{g}</option>)}
        </select>
        <select name="language" defaultValue={language ?? ""} className="rounded-md border border-stone-300 bg-transparent px-2 py-1.5 text-sm dark:border-stone-700">
          <option value="">All languages</option>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className={`${btnOutlineCls} py-1.5 text-sm`}>Filter</button>
      </form>
      {books.length === 0 ? <p className="text-sm text-stone-500">The pool is empty.</p> : (
        <ul className="space-y-3">
          {books.map((b) => (
            <li key={b.id} className="rounded-lg border border-stone-200 p-4 dark:border-stone-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link href={`/editor/books/${b.id}`} className="font-semibold underline">{b.title}</Link>
                  <p className="text-xs text-stone-500">{LANGUAGES[b.language] ?? b.language} · {b.genres.join(", ")} · {b._count.chapters} chapters · by {b.submitter.displayName} · {b.createdAt.toDateString()}</p>
                  <p className="mt-2 line-clamp-2 text-sm">{b.synopsis}</p>
                </div>
                <form action={claimAction}><input type="hidden" name="bookId" value={b.id} /><button className={btnOutlineCls}>Start reviewing</button></form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function Reviewing({ editorId }: { editorId: string }) {
  const books = await db.book.findMany({ where: { status: "UNDER_REVIEW", reviewingEditorId: editorId }, orderBy: { updatedAt: "asc" }, include: { submitter: true } });
  return books.length === 0 ? <p className="text-sm text-stone-500">Nothing under review. Claim a book from the pool.</p> : (
    <ul className="divide-y divide-stone-200 dark:divide-stone-800">
      {books.map((b) => (
        <li key={b.id} className="flex justify-between py-3"><Link href={`/editor/books/${b.id}`} className="underline">{b.title}</Link><span className="text-sm text-stone-500">{b.submitter.displayName} · {b.submitter.role === "AUTHOR" ? "existing author" : "new submitter"}</span></li>
      ))}
    </ul>
  );
}

async function MyBooks({ editorId }: { editorId: string }) {
  const books = await db.book.findMany({
    where: { editorId, status: { in: ["ACCEPTED", "ON_SALE", "UNLISTED"] } },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    include: { penName: true, _count: { select: { chapters: true, purchases: true, wishlist: true, likes: true } } },
  });
  return books.length === 0 ? <p className="text-sm text-stone-500">No books yet.</p> : (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-stone-500"><tr><th className="py-2">Title</th><th>Status</th><th>Pen name</th><th>Chapters</th><th>Sales</th><th>Likes</th><th>Wishlists</th></tr></thead>
        <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
          {books.map((b) => (
            <tr key={b.id}>
              <td className="py-2"><Link href={`/editor/books/${b.id}`} className="underline">{b.title}</Link></td>
              <td><StatusBadge status={b.status} /></td><td>{b.penName?.name ?? "—"}</td>
              <td>{b._count.chapters}</td><td>{b._count.purchases}</td><td>{b._count.likes}</td><td>{b._count.wishlist}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function MyAuthors({ editorId, isAdmin }: { editorId: string; isAdmin: boolean }) {
  const [authors, editors] = await Promise.all([
    db.authorProfile.findMany({
      where: isAdmin ? {} : { OR: [{ editorId }, { penNames: { some: { editorId } } }] },
      include: { user: { include: { authorDetails: true } }, bank: true, penNames: { include: { editor: { include: { user: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    db.editorProfile.findMany({ where: { user: { role: { in: ["EDITOR", "ADMIN"] }, status: "ACTIVE" } }, include: { user: true } }),
  ]);
  const editorSelect = (name: string, exclude?: string | null) => (
    <select name={name} required defaultValue="" className={inputCls}>
      <option value="" disabled>Choose editor…</option>
      {editors.filter((e) => e.id !== exclude).map((e) => <option key={e.id} value={e.id}>{e.user.displayName}</option>)}
    </select>
  );
  const bankRows = (b: NonNullable<(typeof authors)[number]["bank"]>): [string, string][] => [["Holder", b.holder === "TRUSTEE" ? "Trustee" : "Author"], ["Bank", b.bankName], ["Account number", b.accountNumber], ["Account name", b.accountName], ["Account name (English)", b.accountNameEnglish], ["Bank address", b.bankAddress], ["SWIFT", b.swiftCode]];
  return (
    <div className="space-y-6">
      <Card title="Sign a new author">
        <p className="mb-3 text-sm text-stone-500">Converts an existing reader account into an author account assigned to you.</p>
        <ActionForm action={promoteReaderAction} submitLabel="Make author" className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
          <Field label="Reader's email"><input name="email" type="email" required className={inputCls} /></Field>
          <Field label="Referral code"><input name="referralCode" placeholder="AA1234" maxLength={6} className={`${inputCls} uppercase`} /></Field>
        </ActionForm>
      </Card>
      {authors.length === 0 ? <p className="text-sm text-stone-500">No authors assigned to you yet.</p> : authors.map((a) => {
        const mainEditor = a.editorId === editorId || isAdmin;
        return (
          <Card key={a.id} title={<>{a.user.displayName} <span className="font-mono text-xs font-normal text-stone-500">{a.internalCode}</span></>}>
            <p className="mb-3 text-sm text-stone-500">{a.user.email}{a.user.authorDetails && <> · {a.user.authorDetails.legalName} · {a.user.authorDetails.phone}</>}</p>
            <ul className="mb-4 space-y-2 text-sm">
              {a.penNames.map((p) => (
                <li key={p.id} className="flex flex-wrap items-end justify-between gap-2">
                  <span><Link href={`/pen/${p.slug}`} className="underline">{p.name}</Link> <span className="text-stone-500">· editor: {p.editor?.user.displayName ?? "—"}</span></span>
                  {(mainEditor || p.editorId === editorId) && (
                    <ActionForm action={transferPenAction} submitLabel="Move pen name" className="flex flex-wrap items-end gap-2">
                      <input type="hidden" name="penNameId" value={p.id} />
                      <div className="w-44">{editorSelect("toEditorId", p.editorId)}</div>
                    </ActionForm>
                  )}
                </li>
              ))}
              {a.penNames.length === 0 && <li className="text-stone-500">No pen names yet.</li>}
            </ul>
            <div className="grid gap-4 lg:grid-cols-2">
              {mainEditor && a.penNames.length < 5 && (
                <ActionForm action={addPenNameAction} submitLabel="Add pen name" className="flex flex-col gap-2">
                  <input type="hidden" name="authorId" value={a.id} />
                  <Field label="New pen name"><input name="name" required className={inputCls} /></Field>
                  <Field label="Managed by"><select name="editorId" defaultValue={editorId} className={inputCls}>{editors.map((e) => <option key={e.id} value={e.id}>{e.user.displayName}</option>)}</select></Field>
                </ActionForm>
              )}
              {mainEditor && (
                <ActionForm action={transferAuthorAction} submitLabel="Move author to editor" className="flex flex-col gap-2">
                  <input type="hidden" name="authorId" value={a.id} />
                  <Field label="Move this author (all pen names and books) to" hint="To balance workload between editors.">{editorSelect("toEditorId", a.editorId)}</Field>
                </ActionForm>
              )}
            </div>
            {mainEditor && (
              <div className="mt-5 rounded-lg border border-stone-200 p-4 dark:border-stone-800">
                <p className="mb-2 text-sm font-semibold">Bank details {a.bank ? <span className={`ml-1 text-xs font-normal ${a.bank.status === "APPROVED" ? "text-emerald-700" : "text-amber-700"}`}>{a.bank.status === "IN_REVIEW" ? "waiting for your review" : a.bank.status.toLowerCase()}</span> : <span className="ml-1 text-xs font-normal text-stone-500">not submitted yet</span>}</p>
                {a.bank && (
                  <>
                    <dl className="mb-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{bankRows(a.bank).map(([k, v]) => <div key={k}><dt className="inline text-stone-500">{k}: </dt><dd className="inline font-medium">{v}</dd></div>)}</dl>
                    <div className="flex flex-wrap gap-3">
                      {a.bank.status === "IN_REVIEW" && <form action={approveBankAction}><input type="hidden" name="authorId" value={a.id} /><button className={btnOutlineCls}>Approve bank details</button></form>}
                      {a.bank.status !== "UNLOCKED" && <form action={unlockBankAction}><input type="hidden" name="authorId" value={a.id} /><button className="text-sm underline">Unlock for changes</button></form>}
                    </div>
                  </>
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

async function HomepageProposals({ editorId }: { editorId: string }) {
  const periods = schedulablePeriods();
  const [books, mine] = await Promise.all([
    db.book.findMany({ where: { editorId, status: "ON_SALE" }, orderBy: { title: "asc" }, select: { id: true, title: true } }),
    db.homepageSlot.findMany({ where: { proposedById: editorId, endsAt: { gt: new Date() } }, orderBy: [{ startsAt: "asc" }, { list: "asc" }], include: { book: { select: { title: true } } } }),
  ]);
  const events = await db.featureEvent.findMany({ where: { endsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" }, include: { entries: { where: { book: { editorId } }, include: { book: { select: { title: true } } } } } });
  const fmt = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const label = (start: Date) => { const p = periods.find((x) => x.start.getTime() === start.getTime()) ?? { start, end: start }; return `${fmt(p.start)} – ${fmt(new Date(p.end.getTime() - 1))}`; };
  const statusCls = { PROPOSED: "text-stone-500", APPROVED: "text-green-700", DECLINED: "text-red-700" } as const;
  return (
    <div className="space-y-6">
      <p className="text-sm text-stone-500">Submit your list every two weeks. Admins pick which books go on the home page. You can propose for the current and the next period.</p>
      <Card title="Propose a book">
        {books.length === 0 ? <p className="text-sm text-stone-500">You have no books on sale yet.</p> : (
          <ActionForm action={proposeSlotAction} submitLabel="Propose" className="grid gap-2 sm:grid-cols-[1fr_11rem_12rem_auto] sm:items-end">
            <Field label="Book"><select name="bookId" className={inputCls}>{books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></Field>
            <Field label="List"><select name="list" className={inputCls}>{Object.entries(LIST_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Period"><select name="period" className={inputCls}>{periods.map((p, i) => <option key={i} value={p.start.toISOString()}>{i === 0 ? "Current" : "Next"}: {label(p.start)}</option>)}</select></Field>
          </ActionForm>
        )}
      </Card>
      <Card title="Your proposals">
        {mine.length === 0 ? <p className="text-sm text-stone-500">None yet.</p> : (
          <ul className="divide-y divide-stone-200 text-sm dark:divide-stone-800">{mine.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{s.book.title} <span className="text-stone-500">· {LIST_LABELS[s.list]} · {label(s.startsAt)}</span></span>
              <span className="flex items-center gap-3">
                <span className={statusCls[s.status]}>{s.status.toLowerCase()}</span>
                {s.status === "PROPOSED" && <form action={withdrawProposalAction}><input type="hidden" name="slotId" value={s.id} /><button className="text-xs underline">Withdraw</button></form>}
              </span>
            </li>
          ))}</ul>
        )}
      </Card>
      {events.length > 0 && (
        <Card title="Event features (holidays and specials)">
          <div className="space-y-5">
            {events.map((e) => (
              <div key={e.id} className="rounded-lg border border-stone-200 p-4 dark:border-stone-800">
                <p className="font-semibold">{e.title} <span className="text-xs font-normal text-stone-500">· {e.startsAt.toLocaleDateString()} – {e.endsAt.toLocaleDateString()}</span></p>
                {e.subtitle && <p className="text-sm text-stone-500">{e.subtitle}</p>}
                <ul className="my-2 text-sm">{e.entries.map((x) => <li key={x.id}>{x.book.title} <span className="text-stone-500">· {x.status.toLowerCase()}</span></li>)}</ul>
                {books.length > 0 && (
                  <ActionForm action={proposeEventBookAction} submitLabel="Submit book" className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                    <input type="hidden" name="eventId" value={e.id} />
                    <Field label="Book"><select name="bookId" className={inputCls}>{books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></Field>
                  </ActionForm>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

async function EditorStats({ editorId, period }: { editorId: string; period?: string }) {
  const p = reportPeriod(period);
  const s = await salesStats({ editorId }, p);
  return (
    <div className="space-y-4">
      <PeriodPicker base="/editor?tab=stats" active={p.key} />
      <p className="text-sm text-stone-500">Books and authors you manage · {p.label}. Wishlists, likes and ratings are all-time.</p>
      <SalesStatsView s={s} />
    </div>
  );
}
