import { ActionForm } from "./ActionForm";
import { FormattedTextarea } from "./FormattedTextarea";
import { Field, inputCls } from "./ui";
import { submitBookAction } from "@/app/author/actions";
import { languageNames } from "@/lib/languages";
import { ID_TYPES } from "@/lib/author-details";
import { MAX_GENRES_PER_BOOK } from "@/lib/genres";

type Details = { legalName: string; dateOfBirth: Date; nationality: string; idType: string; idNumber: string; address: string; phone: string } | null;

export async function SubmissionForm({ penNames, showReferral, genres, details }: { penNames?: { id: string; name: string }[]; showReferral: boolean; genres: string[]; details: Details }) {
  const LANGUAGES = await languageNames();
  return (
    <ActionForm action={submitBookAction} submitLabel="Submit book" className="flex flex-col gap-4">
      <fieldset className="space-y-4 rounded-xl border border-stone-200 p-4 dark:border-stone-800">
        <legend className="px-1 font-display text-lg font-semibold">About you</legend>
        <p className="text-sm text-stone-500">Needed for your publishing contract and payments. Only you, your editor and InkLucus administrators can see it.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Legal name (as on your ID)"><input name="legalName" required maxLength={120} defaultValue={details?.legalName} autoComplete="name" className={inputCls} /></Field>
          <Field label="Date of birth"><input name="authorDob" type="date" required defaultValue={details?.dateOfBirth.toISOString().slice(0, 10)} className={inputCls} /></Field>
          <Field label="Nationality"><input name="nationality" required maxLength={60} defaultValue={details?.nationality} placeholder="Zimbabwean" className={inputCls} /></Field>
          <Field label="Contact telephone"><input name="phone" type="tel" required maxLength={30} defaultValue={details?.phone} placeholder="+263 77 123 4567" autoComplete="tel" className={inputCls} /></Field>
          <Field label="Type of ID">
            <select name="idType" required defaultValue={details?.idType ?? ""} className={inputCls}>
              <option value="" disabled>Choose…</option>{ID_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="ID number"><input name="idNumber" required maxLength={40} defaultValue={details?.idNumber} className={inputCls} /></Field>
        </div>
        <Field label="Mailing address"><textarea name="address" required rows={2} maxLength={500} defaultValue={details?.address} autoComplete="street-address" className={inputCls} /></Field>
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-stone-200 p-4 dark:border-stone-800">
        <legend className="px-1 font-display text-lg font-semibold">Your book</legend>
        <Field label="Book title"><input name="title" required maxLength={150} className={inputCls} /></Field>
        {penNames && penNames.length > 0 && (
          <Field label="Publish under pen name" hint="Books under a pen name go to that pen name's editor.">
            <select name="penNameId" className={inputCls}>
              <option value="">Decide with my editor</option>
              {penNames.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Synopsis" hint="What is the book about? 20–3000 characters.">
          <textarea name="synopsis" required minLength={20} maxLength={3000} rows={4} className={inputCls} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Language">
            <select name="language" className={inputCls}>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          <Field label="Age rating">
            <select name="ageRating" className={inputCls}>
              <option value="ALL">All ages</option><option value="TEEN_13">13+</option><option value="MATURE_16">16+</option><option value="ADULT_18">18+</option>
            </select>
          </Field>
          <Field label="Estimated size (words)" hint="The whole book, when finished"><input name="estimatedWords" type="number" min={100} required placeholder="80000" className={inputCls} /></Field>
        </div>
        <fieldset className="text-sm">
          <legend className="mb-1 font-medium">Genres (up to {MAX_GENRES_PER_BOOK})</legend>
          <div className="flex flex-wrap gap-3">
            {genres.map((g) => <label key={g} className="flex items-center gap-1"><input type="checkbox" name="genres" value={g} /> {g}</label>)}
          </div>
        </fieldset>
        <FormattedTextarea label="Manuscript" hint='Paste your first chapters (up to 30). Start each chapter with a line like "# Chapter 1: The River".' name="manuscript" required rows={14} className={`${inputCls} font-mono text-sm`} placeholder={"# Chapter 1: The River\nIt was raining when…\n\n# Chapter 2: …"} />
        <Field label="Note to the editor (optional)"><textarea name="note" rows={2} maxLength={1000} className={inputCls} /></Field>
        {showReferral && (
          <Field label="Referral code (optional)" hint="If an author scout or campaign referred you, e.g. AA1234.">
            <input name="referralCode" maxLength={6} className={`${inputCls} uppercase`} />
          </Field>
        )}
      </fieldset>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="agree" className="mt-1" /> This is my original work, the details above are correct, and I meet the requirements.</label>
    </ActionForm>
  );
}
