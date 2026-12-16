import { ActionForm } from "./ActionForm";
import { ChapterText } from "./ChapterText";
import { FormattedTextarea } from "./FormattedTextarea";
import { Field, inputCls } from "./ui";
import { editChapterAction } from "@/app/author/actions";
import { deleteChapterAction } from "@/app/editor/actions";

type Ch = { id: string; number: number; title: string; content: string; wordCount: number };

/**
 * Chapter list for authors and editors. `editable` shows an edit form per chapter (with bold/italic);
 * `deletable` (editors) adds a delete button that renumbers the following chapters.
 */
export function ManuscriptView({ chapters, editable, deletable, bookId, back }: { chapters: Ch[]; editable?: boolean; deletable?: boolean; bookId?: string; back?: string }) {
  if (chapters.length === 0) return <p className="text-sm text-stone-500">No chapters yet.</p>;
  return (
    <div className="divide-y divide-stone-200 dark:divide-stone-800">
      {chapters.map((c) => (
        <details key={c.id} className="py-2">
          <summary className="cursor-pointer">
            {c.number}. {c.title} <span className="text-xs text-stone-500">· {c.wordCount.toLocaleString()} words</span>
          </summary>
          <div className="mt-3 max-h-[60vh] overflow-y-auto rounded-lg bg-stone-100 p-4 dark:bg-stone-900"><ChapterText content={c.content} /></div>
          {(editable || deletable) && (
            <div className="mt-3 flex flex-col gap-3">
              {editable && (
                <details className="rounded-lg border border-stone-200 p-3 dark:border-stone-800">
                  <summary className="cursor-pointer text-sm font-medium">Edit this chapter</summary>
                  <ActionForm action={editChapterAction} submitLabel="Save chapter" resetOnSuccess={false} className="mt-3 flex flex-col gap-3">
                    <input type="hidden" name="chapterId" value={c.id} /><input type="hidden" name="back" value={back ?? ""} />
                    <Field label="Title"><input name="title" defaultValue={c.title} className={inputCls} /></Field>
                    <FormattedTextarea label="Text" name="content" required rows={14} defaultValue={c.content} className={inputCls} />
                  </ActionForm>
                </details>
              )}
              {deletable && bookId && (
                <ActionForm action={deleteChapterAction} submitLabel={`Delete chapter ${c.number}`} className="flex flex-col items-start gap-1">
                  <input type="hidden" name="bookId" value={bookId} /><input type="hidden" name="number" value={c.number} />
                  <span className="text-xs text-stone-500">Later chapters move up one number. This can&apos;t be undone.</span>
                </ActionForm>
              )}
            </div>
          )}
        </details>
      ))}
    </div>
  );
}
