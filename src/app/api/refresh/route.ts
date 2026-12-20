import { requireAuth } from "@/lib/auth";
import { runRefresh, RefreshBusyError, type Part } from "@/lib/pipeline";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 300;

export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { parts?: Part[] };
  const parts = (body.parts ?? ["news", "trends", "hooks"]).filter((p): p is Part => ["news", "trends", "hooks"].includes(p));
  try {
    return Response.json(await runRefresh("manual", parts.length ? parts : undefined));
  } catch (e) {
    const status = e instanceof RefreshBusyError ? 409 : 500;
    return Response.json({ error: errorMessage(e) }, { status });
  }
}
