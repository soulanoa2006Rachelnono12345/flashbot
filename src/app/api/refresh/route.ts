import { after } from "next/server";
import { requireAuth } from "@/lib/auth";
import { executeRun, startRun, RefreshBusyError } from "@/lib/pipeline";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 300;

// Starts a refresh and answers at once; the work continues in the background
// (the client follows it through GET /api/status?run=<id>).
export async function POST() {
  const denied = await requireAuth();
  if (denied) return denied;
  try {
    const runId = await startRun("manual");
    after(() => executeRun(runId).catch((e) => console.error("[refresh] run failed", e)));
    return Response.json({ runId, started: true }, { status: 202 });
  } catch (e) {
    const status = e instanceof RefreshBusyError ? 409 : 500;
    return Response.json({ error: errorMessage(e) }, { status });
  }
}
