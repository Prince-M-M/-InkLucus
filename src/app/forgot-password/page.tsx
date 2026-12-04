import { ActionForm } from "@/components/ActionForm";
import { AuthShell } from "@/components/AuthShell";
import { Field, inputCls } from "@/components/ui";
import { requestResetAction } from "@/app/account/actions";

export default function ForgotPassword() {
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a link to choose a new password.">
      <ActionForm action={requestResetAction} submitLabel="Send reset link" inlineSuccess>
        <Field label="Email"><input name="email" type="email" required autoComplete="email" className={inputCls} /></Field>
      </ActionForm>
    </AuthShell>
  );
}
