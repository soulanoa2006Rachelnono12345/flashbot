import { isCronAuthorized } from "@/lib/auth";
import { runRefresh, RefreshBusyError } from "@/lib/pipeline";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 300;

// Called every 15 minutes by GitHub Actions and once a day by Vercel Cron.
async function handle(req: Request) {
  if (!isCronAuthorized(req)) return Response.json({ error: "Non autorisé" }, { status: 401 });
  try {
    return Response.json(await runRefresh("cron"));
  } catch (e) {
    const status = e instanceof RefreshBusyError ? 409 : 500;
    return Response.json({ error: errorMessage(e) }, { status });
  }
}

export const GET = handle;
export const POST = handle;
