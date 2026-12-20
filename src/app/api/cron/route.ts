import { isCronAuthorized } from "@/lib/auth";
import { runRefresh, RefreshBusyError, type Part } from "@/lib/pipeline";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 300;

// Called by Vercel Cron (GET) or GitHub Actions (GET/POST) with Authorization: Bearer CRON_SECRET.
async function handle(req: Request) {
  if (!isCronAuthorized(req)) return Response.json({ error: "Non autorisé" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("parts");
  const parts = q ? (q.split(",").filter((p) => ["news", "trends", "hooks"].includes(p)) as Part[]) : undefined;
  try {
    return Response.json(await runRefresh("cron", parts?.length ? parts : undefined));
  } catch (e) {
    return Response.json({ error: errorMessage(e) }, { status: e instanceof RefreshBusyError ? 409 : 500 });
  }
}
export const GET = handle;
export const POST = handle;
