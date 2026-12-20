import { requireAuth } from "@/lib/auth";
import { recentRuns, runById, sourceStatuses } from "@/lib/queries";
import { aiConfigured } from "@/lib/ai";

export async function GET(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("run");
  if (id) {
    const run = await runById(id);
    return run ? Response.json({ run }) : Response.json({ error: "Actualisation introuvable" }, { status: 404 });
  }
  const [runs, sources] = await Promise.all([recentRuns(10), sourceStatuses()]);
  return Response.json({ runs, sources, ai: aiConfigured() });
}
