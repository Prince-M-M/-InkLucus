import { Fragment } from "react";

/** Renders *italic*, **bold** and ***bold italic*** without ever interpreting HTML. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^\*\*\*[^*]+\*\*\*$/.test(p)) return <strong key={i}><em>{p.slice(3, -3)}</em></strong>;
        if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (/^\*[^*]+\*$/.test(p)) return <em key={i}>{p.slice(1, -1)}</em>;
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

const SCENE_BREAK = /^\s*(\*\s*){3,}\s*$|^\s*(#|~|-\s*){3,}\s*$/;

/**
 * Chapter body. Blank lines separate paragraphs (or stanzas); single newlines are line breaks.
 * A line of *** is a scene break. Poetry keeps its line layout.
 */
export function ChapterText({ content, poetry = false }: { content: string; poetry?: boolean }) {
  const blocks = content.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  let first = true;
  return (
    <div className={`prose-reading ${poetry ? "text-center sm:text-left" : ""}`}>
      {blocks.map((b, i) => {
        if (SCENE_BREAK.test(b)) return <p key={i} aria-label="Scene break" className="!my-8 text-center tracking-[1em] text-gold-500">✦ ✦ ✦</p>;
        const lines = b.split("\n");
        const cls = first && !poetry ? "dropcap" : "";
        first = false;
        return (
          <p key={i} className={`${cls} ${poetry ? "!mt-6 leading-[1.9]" : ""}`}>
            {lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}<Inline text={l} /></Fragment>)}
          </p>
        );
      })}
    </div>
  );
}
