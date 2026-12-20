import { after } from "next/server";
import { requireAuth } from "@/lib/auth";
import { executeRun, startRun, RefreshBusyError, type Part } from "@/lib/pipeline";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 300;

// Starts a refresh and answers at once; the work continues in the background
// (the client follows it through GET /api/status?run=<id>).
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { parts?: Part[] };
  const parts = (body.parts ?? ["news", "trends", "hooks"]).filter((p): p is Part => ["news", "trends", "hooks"].includes(p));
  const list: Part[] = parts.length ? parts : ["news", "trends", "hooks"];
  try {
    const runId = await startRun("manual", list);
    after(() => executeRun(runId, list).catch((e) => console.error("[refresh] run failed", e)));
    return Response.json({ runId, started: true }, { status: 202 });
  } catch (e) {
    const status = e instanceof RefreshBusyError ? 409 : 500;
    return Response.json({ error: errorMessage(e) }, { status });
  }
}
