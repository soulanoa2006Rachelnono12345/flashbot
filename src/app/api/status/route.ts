import { requireAuth } from "@/lib/auth";
import { recentRuns, sourceStatuses } from "@/lib/queries";
import { aiConfigured } from "@/lib/ai";

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  const [runs, sources] = await Promise.all([recentRuns(10), sourceStatuses()]);
  return Response.json({ runs, sources, ai: aiConfigured() });
}
