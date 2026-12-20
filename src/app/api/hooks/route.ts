import { requireAuth } from "@/lib/auth";
import { generateHookBatch } from "@/lib/pipeline";
import { latestHooks } from "@/lib/queries";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 120;

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { tone, newsId } = (await req.json().catch(() => ({}))) as { tone?: string; newsId?: string };
  if (newsId && !/^[0-9a-f-]{36}$/i.test(newsId)) return Response.json({ error: "Article invalide" }, { status: 400 });
  try {
    await generateHookBatch(tone, newsId || undefined);
    return Response.json({ hooks: await latestHooks() });
  } catch (e) {
    return Response.json({ error: errorMessage(e) }, { status: 500 });
  }
}
