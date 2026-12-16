import { languageNames } from "@/lib/languages";
import { btnCls, inputCls } from "./ui";

export async function SearchBar({ q, genre, language, genres }: { q?: string; genre?: string; language?: string; genres: string[] }) {
  const LANGUAGES = await languageNames();
  const select = `${inputCls} sm:w-44`;
  return (
    <form action="/browse" role="search" className="flex flex-col gap-2 sm:flex-row">
      <input name="q" defaultValue={q} aria-label="Search" placeholder="Search titles or pen names…" className={`${inputCls} sm:flex-1`} />
      <select name="genre" aria-label="Genre" defaultValue={genre ?? ""} className={select}>
        <option value="">All genres</option>
        {genres.map((g) => <option key={g}>{g}</option>)}
      </select>
      <select name="language" aria-label="Language" defaultValue={language ?? ""} className={select}>
        <option value="">All languages</option>
        {Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <button className={btnCls}>Search</button>
    </form>
  );
}
