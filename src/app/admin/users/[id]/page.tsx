import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdminArea } from "@/lib/guards";
import { formatCents } from "@/lib/money";
import { DEFAULT_DELETE_AFTER_DAYS, FORFEIT_AFTER_YEARS, STATUS_LABEL, canModerate, deletionBlockers } from "@/lib/moderation";
import { editorWorkload } from "@/lib/staff";
import { ActionForm } from "@/components/ActionForm";
import { Card, Field, Notice, ACCOUNT_STATUS_STYLE, inputCls } from "@/components/ui";
import { changeRoleAction, clearFlagsAction, deleteAccountAction, resetLinkAction, setStatusAction } from "@/app/admin/actions";

const EVENT_LABEL: Record<string, string> = {
  STATUS_CHANGED: "Status", FLAGS_CLEARED: "Flags cleared", ACCOUNT_DELETED: "Account deleted", WALLET_FORFEITED: "Wallet forfeited",
  RESET_LINK_CREATED: "Password reset link", BANK_DETAILS_UNLOCKED: "Bank details", NOTE: "Note",
};

export default async function AdminUser({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireAdminArea();
  const isAdmin = me.role === "ADMIN";
  const u = await db.user.findUnique({
    where: { id },
    include: {
      authorProfile: { include: { referral: true, editor: { include: { user: true } } } },
      editorProfile: true,
      wallet: true,
      flagsReceived: { orderBy: { createdAt: "desc" }, include: { reporter: true } },
      appeals: { orderBy: { createdAt: "desc" } },
      roleChanges: { orderBy: { createdAt: "desc" }, include: { actor: true } },
      accountEvents: { orderBy: { createdAt: "desc" }, include: { actor: true } },
      _count: { select: { purchases: true, comments: true, reviews: true } },
    },
  });
  if (!u) notFound();
  const [workload, blockers] = await Promise.all([u.editorProfile ? editorWorkload(u.editorProfile.id) : null, deletionBlockers(u.id)]);
  const manageable = canModerate(me, u) && !u.deletedAt;
  const balance = u.wallet?.balanceCents ?? 0;
  const history = [
    ...u.accountEvents.map((e) => ({ at: e.createdAt, what: EVENT_LABEL[e.type] ?? e.type, note: e.note, by: e.actor?.displayName ?? "System" })),
    ...u.roleChanges.map((r) => ({ at: r.createdAt, what: "Account type", note: `${r.fromRole.toLowerCase()} → ${r.toRole.toLowerCase()}${r.note ? ` · ${r.note}` : ""}`, by: r.actor.displayName })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  const forfeitDate = u.status === "RESTRICTED_2" && u.restrictedAt ? new Date(new Date(u.restrictedAt).setUTCFullYear(u.restrictedAt.getUTCFullYear() + FORFEIT_AFTER_YEARS)) : null;

  return (
    <div className="space-y-6">
      <Link href="/admin?tab=users" className="text-sm underline">← Accounts</Link>
      <header>
        <h1 className="text-2xl font-bold">{u.displayName}</h1>
        <p className="text-sm text-stone-500">{u.email} · {u.role.toLowerCase()} · <span className={ACCOUNT_STATUS_STYLE[u.status]}>{STATUS_LABEL[u.status]}</span> · joined {u.createdAt.toLocaleDateString()}</p>
        {u.authorProfile && <p className="text-sm text-stone-500">Author ID <span className="font-mono">{u.authorProfile.internalCode}</span> · referral {u.authorProfile.referral.label} · editor {u.authorProfile.editor?.user.displayName ?? "—"}</p>}
      </header>
      {u.deletedAt && <Notice tone="warn">This account was deleted on {u.deletedAt.toLocaleDateString()}. Personal data was removed; purchase records are kept for accounting.</Notice>}
      {!u.deletedAt && u.status !== "ACTIVE" && (
        <Notice tone="warn">
          {STATUS_LABEL[u.status]}: {u.statusReason}
          {u.deletionScheduledAt && <> · deletion due {u.deletionScheduledAt.toLocaleDateString()}</>}
          {forfeitDate && balance > 0 && <> · any wallet balance is forfeited on {forfeitDate.toLocaleDateString()}</>}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <p>Purchases <b>{u._count.purchases}</b></p><p>Comments <b>{u._count.comments}</b></p><p>Reviews <b>{u._count.reviews}</b></p>
        {u.wallet && <p>Wallet <b>{isAdmin ? formatCents(balance) : balance > 0 ? "has money" : "empty"}</b></p>}
      </div>

      {!manageable ? (
        !u.deletedAt && <Notice>{u.id === me.id ? "This is your own account. Another admin has to change it." : u.role === "ADMIN" ? "Admin accounts can only be changed by changing their account type (admins only)." : "Moderators can't change other moderators."}</Notice>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card title="Restrict or block">
            <ActionForm action={setStatusAction} submitLabel="Update status" resetOnSuccess={false}>
              <input type="hidden" name="userId" value={u.id} />
              <Field label="Status">
                <select name="status" defaultValue={u.status} className={inputCls}>
                  <option value="ACTIVE">Active</option>
                  <option value="RESTRICTED">Restricted (level 1): can read and spend wallet on books; can&apos;t add money, comment or review</option>
                  <option value="RESTRICTED_2">Restricted (level 2, closing): as level 1; delete once the wallet is empty, balance forfeited after {FORFEIT_AFTER_YEARS} years</option>
                  <option value="BLOCKED">Blocked: deleted after the grace period unless they appeal (only if the wallet is empty)</option>
                </select>
              </Field>
              <Field label="Reason (shown to the user)"><textarea name="reason" rows={2} defaultValue={u.statusReason ?? ""} className={inputCls} /></Field>
              <Field label="Delete after (days, if blocked)"><input name="days" type="number" min={1} defaultValue={DEFAULT_DELETE_AFTER_DAYS} className={inputCls} /></Field>
            </ActionForm>
          </Card>

          <Card title="Delete account">
            {blockers.length ? (
              <><p className="mb-2 text-sm">This account can&apos;t be deleted yet:</p><ul className="list-disc space-y-1 pl-5 text-sm text-amber-800 dark:text-amber-300">{blockers.map((b) => <li key={b}>{b}</li>)}</ul></>
            ) : (
              <ActionForm action={deleteAccountAction} submitLabel="Delete account permanently">
                <input type="hidden" name="userId" value={u.id} />
                <p className="text-sm text-stone-500">Removes personal details, comments and reviews. Purchase and wallet records are kept for accounting. This can&apos;t be undone.</p>
                <Field label="Reason (for the account history)"><input name="reason" required className={inputCls} /></Field>
                <Field label="Type DELETE to confirm"><input name="confirm" required autoComplete="off" className={inputCls} /></Field>
              </ActionForm>
            )}
          </Card>

          <Card title="Password help">
            <p className="mb-3 text-sm text-stone-500">If the user can&apos;t receive the reset email, create a one-time link (valid 24 hours) and send it to them privately, e.g. on WhatsApp.</p>
            <ActionForm action={resetLinkAction} submitLabel="Create reset link" inlineSuccess><input type="hidden" name="userId" value={u.id} /></ActionForm>
          </Card>

          {isAdmin && (
            <Card title="Account type">
              {u.role === "AUTHOR" ? <p className="text-sm text-stone-500">Author accounts keep their type. Use restrict or block if needed.</p> : (
                <ActionForm action={changeRoleAction} submitLabel="Change type" resetOnSuccess={false}>
                  <input type="hidden" name="userId" value={u.id} />
                  <Field label="New type">
                    <select name="role" defaultValue={u.role} className={inputCls}>
                      <option value="READER">Reader</option><option value="EDITOR">Editor</option><option value="ACCOUNTING">Accounting</option><option value="MODERATOR">Moderator</option><option value="ADMIN">Admin</option>
                    </select>
                  </Field>
                  <Field label="Note (optional)"><input name="note" className={inputCls} /></Field>
                  {workload && workload.total > 0 && <p className="text-xs text-stone-500">Manages {workload.authors} authors, {workload.books} books and {workload.reviewing} reviews. Hand these over before removing editor rights.</p>}
                </ActionForm>
              )}
            </Card>
          )}
        </div>
      )}

      <Card title={`Flags (${u.flagsReceived.length})`}>
        {u.flagsReceived.length === 0 ? <p className="text-sm text-stone-500">None.</p> : (
          <>
            <ul className="mb-4 space-y-1 text-sm">{u.flagsReceived.map((f) => <li key={f.id}>{f.createdAt.toLocaleDateString()}: “{f.reason}” by {f.reporter.displayName}</li>)}</ul>
            {manageable && (
              <ActionForm action={clearFlagsAction} submitLabel="Clear flags" className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
                <input type="hidden" name="userId" value={u.id} />
                <Field label="Note (saved in the account history)"><input name="note" placeholder="Reviewed: no breach found" className={inputCls} /></Field>
              </ActionForm>
            )}
          </>
        )}
      </Card>
      <Card title="Appeals">
        {u.appeals.length === 0 ? <p className="text-sm text-stone-500">None.</p> : (
          <ul className="space-y-2 text-sm">{u.appeals.map((a) => (
            <li key={a.id}>{a.createdAt.toLocaleDateString()}: {a.message}{a.resolved && <p className="text-stone-500">→ {a.reinstated ? "Reinstated" : "Declined"}: {a.resolution}</p>}{!a.resolved && <span className="ml-1 text-amber-700">(waiting)</span>}</li>
          ))}</ul>
        )}
      </Card>
      <Card title="Account history">
        {history.length === 0 ? <p className="text-sm text-stone-500">No changes yet.</p> : (
          <ul className="space-y-1.5 text-sm">{history.map((h, i) => (
            <li key={i}><span className="text-stone-500">{h.at.toLocaleString()}</span> · <b>{h.what}</b>{h.note && <>: {h.note}</>} <span className="text-stone-500">· by {h.by}</span></li>
          ))}</ul>
        )}
      </Card>
    </div>
  );
}
