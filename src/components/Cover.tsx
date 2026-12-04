import { TypeCover } from "./BookCard";

export function Cover({ url, title, author, className = "" }: { url: string | null; title: string; author?: string; className?: string }) {
  return (
    <div className={`shadow-book relative aspect-[2/3] overflow-hidden rounded-lg bg-stone-200 ring-1 ring-black/5 dark:bg-stone-800 ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Cover of ${title}`} className="h-full w-full object-cover" />
      ) : (
        <TypeCover title={title} author={author} />
      )}
    </div>
  );
}
