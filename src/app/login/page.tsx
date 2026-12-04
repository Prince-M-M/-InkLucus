import Link from "next/link";
import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "@/components/AuthShell";
import { Field, inputCls } from "@/components/ui";
import { login } from "@/app/account/actions";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue reading.">
      <ActionForm action={login} submitLabel="Log in" className="flex flex-col gap-4">
        {next && <input type="hidden" name="next" value={next} />}
        <Field label="Email"><input name="email" type="email" autoComplete="email" required className={inputCls} /></Field>
        <Field label="Password"><input name="password" type="password" autoComplete="current-password" required className={inputCls} /></Field>
      </ActionForm>
      <div className="mt-6 flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="font-medium text-gold-700 hover:underline dark:text-gold-400">Forgot your password?</Link>
        <span className="text-stone-500">No account? <Link href="/register" className="font-semibold text-stone-900 underline dark:text-white">Sign up</Link></span>
      </div>
    </AuthShell>
  );
}
