import { db } from "@/lib/db";
import { errorMessage } from "@/lib/collect/http";

export const dynamic = "force-dynamic";

// Public, content-free health check: counts and collection errors only (no titles, no personal data).
const scrub = (s: string) => s.replace(/postgres(ql)?:\/\/\S+/gi, "[db]").replace(/postgres\.[a-z0-9]+/gi, "[db]").slice(0, 200);

export async function GET() {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null;
  try {
    const sql = db();
    const runs = await sql<{ trigger: string; status: string; started_at: Date; finished_at: Date | null; stats: Record<string, unknown>; errors: { part: string; source?: string; message: string }[] }[]>`
      select trigger, status, started_at, finished_at, stats - 'signals' as stats, errors from runs order by started_at desc limit 5`;
    const [counts] = await sql<{ news: number; trends: number; articles: number }[]>`
      select (select count(*)::int from news_items) news, (select count(*)::int from trends) trends, (select count(*)::int from articles) articles`;
    const sources = await sql<{ name: string; ok: boolean; last_count: number; last_error: string | null }[]>`select name, ok, last_count, last_error from source_status order by ok, name`;
    return Response.json({
      ok: true, commit, counts,
      runs: runs.map((r) => ({ ...r, errors: r.errors.map((e) => ({ ...e, message: scrub(e.message) })) })),
      sources: sources.map((s) => ({ ...s, last_error: s.last_error && scrub(s.last_error) })),
    });
  } catch (e) {
    return Response.json({ ok: false, commit, error: scrub(errorMessage(e)) }, { status: 500 });
  }
}
