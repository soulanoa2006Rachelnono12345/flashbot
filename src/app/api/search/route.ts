import { requireAuth } from "@/lib/auth";
import { searchNews } from "@/lib/queries";

export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ results: [] });
  return Response.json({ results: await searchNews(q) });
}
