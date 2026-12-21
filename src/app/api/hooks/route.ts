import { requireAuth } from "@/lib/auth";
import { generateHooks } from "@/lib/pipeline";
import { hooksFor } from "@/lib/queries";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 120;

/** Generates five new hooks (one per angle) for the chosen news item. */
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { newsId } = (await req.json().catch(() => ({}))) as { newsId?: string };
  if (!newsId || !/^[0-9a-f-]{36}$/i.test(newsId)) return Response.json({ error: "Choisissez d'abord une actualité" }, { status: 400 });
  try {
    const { batchId } = await generateHooks(newsId);
    return Response.json({ hooks: await hooksFor(newsId, batchId) });
  } catch (e) {
    return Response.json({ error: errorMessage(e) }, { status: 500 });
  }
}
