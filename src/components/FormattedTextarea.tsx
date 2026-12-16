"use client";
import { useId, useRef } from "react";

/**
 * Textarea with Bold / Italic buttons. Formatting is stored as **bold** and *italic*,
 * which the reader shows as real bold and italic text.
 */
export function FormattedTextarea({ label, hint, name, rows = 12, defaultValue, required, placeholder, className = "" }: { label: string; hint?: string; name: string; rows?: number; defaultValue?: string; required?: boolean; placeholder?: string; className?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  function wrap(mark: string) {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const selected = value.slice(a, b) || (mark === "**" ? "bold text" : "italic text");
    // Keep spaces outside the markers so "*word *" doesn't break the formatting.
    const lead = selected.match(/^\s*/)![0], trail = selected.match(/\s*$/)![0], core = selected.trim();
    el.setRangeText(`${lead}${mark}${core}${mark}${trail}`, a, b, "end");
    el.focus();
    el.setSelectionRange(a + lead.length + mark.length, a + lead.length + mark.length + core.length);
  }
  const btn = "rounded-md border border-stone-300 px-2.5 py-1 text-sm hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800";
  return (
    // Not wrapped in <label>: the toolbar buttons would steal the label from the text box.
    <div className="flex flex-col gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium text-stone-700 dark:text-stone-200">{label}</label>
      <div className="flex items-center gap-2" role="toolbar" aria-label="Formatting">
        <button type="button" onClick={() => wrap("**")} className={`${btn} font-bold`} aria-label="Bold">B</button>
        <button type="button" onClick={() => wrap("*")} className={`${btn} font-serif italic`} aria-label="Italic">I</button>
        <span className="text-xs text-stone-500">Select text, then B or I. A line with *** makes a scene break.</span>
      </div>
      <textarea ref={ref} id={id} name={name} rows={rows} defaultValue={defaultValue} required={required} placeholder={placeholder} className={className} />
      {hint && <span className="text-xs text-stone-500">{hint}</span>}
    </div>
  );
}
