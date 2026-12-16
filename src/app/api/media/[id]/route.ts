import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { mediaAccess } from "@/lib/reading";
import { safeRemoteMediaUrl } from "@/lib/media";

export const dynamic = "force-dynamic";

const PASS_HEADERS = ["content-type", "content-length", "content-range", "accept-ranges", "last-modified", "etag"];

/**
 * Gatekeeper for paid audio/video. Checks access, then streams the file through this server
 * (with Range support for seeking) so the storage link is never revealed to the browser.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const item = await db.mediaItem.findUnique({ where: { id }, include: { book: true } });
  if (!item || item.book.status !== "ON_SALE") return new Response("Not found", { status: 404 });
  const user = await currentUser();
  if (!(await mediaAccess(user, item.bookId, item.kind, item.id))) return new Response("Purchase required", { status: 403 });
  // Only the player may fetch it: a direct visit in a tab gets refused, which discourages "Save as".
  if (req.headers.get("sec-fetch-dest") === "document") return new Response("Open this from the book's Listen/Watch page.", { status: 403 });
  const url = safeRemoteMediaUrl(item.url);
  if (!url) return new Response("Media unavailable", { status: 502 });

  const range = req.headers.get("range");
  let upstream: Response;
  try {
    upstream = await fetch(url, { headers: range ? { Range: range } : {}, redirect: "follow", cache: "no-store" });
  } catch {
    return new Response("Media unavailable", { status: 502 });
  }
  if (!upstream.ok && upstream.status !== 206) return new Response("Media unavailable", { status: 502 });
  const headers = new Headers();
  for (const h of PASS_HEADERS) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set("Cache-Control", "private, no-store");
  headers.set("Content-Disposition", "inline");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(upstream.body, { status: upstream.status, headers });
}
