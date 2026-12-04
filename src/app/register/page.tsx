import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "@/components/AuthShell";
import { Field, inputCls } from "@/components/ui";
import { register } from "@/app/account/actions";

export const metadata: Metadata = { title: "Sign up" };

export default function RegisterPage() {
  return (
    <AuthShell title="Create your account" subtitle="Free to join. Start with free chapters of every book."
      aside={<ul className="space-y-4 text-stone-300">{["First chapters of every book free", "Read offline and listen with text-to-speech", "Pay with EcoCash, OneMoney or card", "Submit your own book to our editors"].map((t) => <li key={t} className="flex gap-3"><span className="text-gold-400">✦</span>{t}</li>)}</ul>}>
      <ActionForm action={register} submitLabel="Sign up" className="flex flex-col gap-4">
        <Field label="Display name"><input name="displayName" required minLength={2} maxLength={40} autoComplete="nickname" className={inputCls} /></Field>
        <Field label="Email"><input name="email" type="email" required autoComplete="email" className={inputCls} /></Field>
        <Field label="Password" hint="At least 8 characters."><input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputCls} /></Field>
        <Field label="Date of birth" hint="Used only to show age-appropriate books. You must be 13 or older."><input name="dateOfBirth" type="date" required className={inputCls} /></Field>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="terms" className="mt-1 accent-gold-500" /> <span>I agree to the <Link href="/terms" className="underline">terms</Link> and <Link href="/privacy" className="underline">privacy policy</Link>.</span></label>
      </ActionForm>
      <p className="mt-6 text-sm text-stone-500">Already have an account? <Link href="/login" className="font-semibold text-stone-900 underline dark:text-white">Log in</Link></p>
    </AuthShell>
  );
}
