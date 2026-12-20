import { requireAuth } from "@/lib/auth";
import { generateHookBatch } from "@/lib/pipeline";
import { latestHooks } from "@/lib/queries";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 120;

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { tone } = (await req.json().catch(() => ({}))) as { tone?: string };
  try {
    await generateHookBatch(tone);
    return Response.json({ hooks: await latestHooks() });
  } catch (e) {
    return Response.json({ error: errorMessage(e) }, { status: 500 });
  }
}
