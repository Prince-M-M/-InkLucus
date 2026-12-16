/**
 * Splits text into short pieces for speech. Phone browsers (Chrome on Android, Safari on iOS)
 * stop speaking long utterances after ~15 seconds or a few thousand characters, which is why
 * full chapters failed while short poems worked. Speaking sentence-sized pieces in a queue avoids it.
 */
export function speechChunks(text: string, max = 220): string[] {
  const clean = text.replace(/\*+/g, "").replace(/\s+\n/g, "\n").trim();
  const sentences = clean.split(/(?<=[.!?…:;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (s.length > max) {
      if (cur) { out.push(cur); cur = ""; }
      // Very long sentence: break at commas or spaces.
      let rest = s;
      while (rest.length > max) {
        let cut = rest.lastIndexOf(", ", max);
        if (cut < max / 2) cut = rest.lastIndexOf(" ", max);
        if (cut <= 0) cut = max;
        out.push(rest.slice(0, cut + 1).trim());
        rest = rest.slice(cut + 1).trim();
      }
      if (rest) cur = rest;
    } else if ((cur + " " + s).trim().length > max) {
      out.push(cur);
      cur = s;
    } else cur = (cur + " " + s).trim();
  }
  if (cur) out.push(cur);
  return out;
}
