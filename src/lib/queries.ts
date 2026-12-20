import "server-only";
import { db } from "./db";
import type { VideoPrep } from "./ai";

export type NewsSource = { name: string; url: string; published_at: string | null };
export type NewsItem = {
  id: string; run_id: string; edition_date: string; rank: number; title: string; category: string; image_url: string | null;
  summary: string; facts: string[]; claims: { who: string; what: string }[]; analysis: string | null; status: string;
  why_video: string | null; angle: string | null; virality: string | null; virality_reason: string | null; priority: boolean;
  sources: NewsSource[]; published_at: string | null; ai: boolean; prep: VideoPrep | null; created_at: string;
};
export type Trend = {
  id: string; rank: number; name: string; description: string; platform: string; why_now: string | null;
  format_example: string | null; adaptation: string | null; example_url: string | null;
  evidence: { label: string; url: string | null }[]; freshness: string; evolution: string | null; detected_at: string; ai?: boolean; kind?: string; image_url?: string | null;
};
export type Hook = { id: string; batch_id: string; text: string; technique: string; topic: string | null; news_item_id: string | null; tone: string | null; created_at: string };
export type Run = { id: string; trigger: string; parts: string[]; status: string; started_at: string; finished_at: string | null; stats: Record<string, unknown>; errors: { part: string; source?: string; message: string }[] };
export type SourceStatus = { source_id: string; name: string; kind: string; ok: boolean; last_count: number; last_ok_at: string | null; last_error: string | null; last_error_at: string | null };
export type Favorite = { id: string; kind: "news" | "trend" | "hook"; ref_id: string | null; payload: Record<string, unknown>; note: string | null; created_at: string };

// postgres.js returns Date objects; serialise for client components.
function plain<T>(rows: unknown): T {
  return JSON.parse(JSON.stringify(rows)) as T;
}

export async function latestNews(): Promise<NewsItem[]> {
  const sql = db();
  return plain(await sql`select *, edition_date::text as edition_date from news_items
    where run_id = (select run_id from news_items order by created_at desc limit 1) order by rank`);
}

export async function newsForDate(date: string): Promise<NewsItem[]> {
  const sql = db();
  return plain(await sql`select *, edition_date::text as edition_date from news_items
    where run_id = (select run_id from news_items where edition_date = ${date} order by created_at desc limit 1) order by rank`);
}

export async function editionDates(): Promise<string[]> {
  const sql = db();
  const rows = await sql<{ d: string }[]>`select distinct edition_date::text as d from news_items order by d desc limit 60`;
  return rows.map((r) => r.d);
}

export async function newsItem(id: string): Promise<NewsItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const sql = db();
  const rows = await sql`select *, edition_date::text as edition_date from news_items where id = ${id}`;
  return rows.length ? plain<NewsItem[]>(rows)[0] : null;
}

export async function savePrep(id: string, prep: VideoPrep) {
  await db()`update news_items set prep = ${db().json(prep as never)} where id = ${id}`;
}

export async function latestTrends(): Promise<Trend[]> {
  const sql = db();
  return plain(await sql`select * from trends where run_id = (select run_id from trends order by detected_at desc limit 1) order by rank`);
}

export async function latestSignals(): Promise<{ source: string; label: string; metric?: string; url?: string; at?: string }[]> {
  const sql = db();
  const rows = await sql<{ s: unknown }[]>`select stats->'signals' as s from runs where stats ? 'signals' order by started_at desc limit 1`;
  return (rows[0]?.s as never) ?? [];
}

export async function latestHooks(): Promise<Hook[]> {
  const sql = db();
  return plain(await sql`select * from hooks where batch_id = (select batch_id from hooks order by created_at desc limit 1) order by position, created_at`);
}

export async function recentRuns(limit = 5): Promise<Run[]> {
  const sql = db();
  return plain(await sql`select id, trigger, parts, status, started_at, finished_at, stats - 'signals' as stats, errors from runs order by started_at desc limit ${limit}`);
}

export async function runById(id: string): Promise<Run | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await db()`select id, trigger, parts, status, started_at, finished_at, stats - 'signals' as stats, errors from runs where id = ${id}`;
  return rows.length ? plain<Run[]>(rows)[0] : null;
}

/** Last run of any kind, and last run that produced data. */
export async function runSummary(): Promise<{ last: Run | null; lastGood: Run | null }> {
  const sql = db();
  const [last] = plain<Run[]>(await sql`select id, trigger, parts, status, started_at, finished_at, '{}'::jsonb as stats, errors from runs order by started_at desc limit 1`);
  const [lastGood] = plain<Run[]>(await sql`select id, trigger, parts, status, started_at, finished_at, '{}'::jsonb as stats, '[]'::jsonb as errors from runs
    where status in ('success', 'partial') order by started_at desc limit 1`);
  return { last: last ?? null, lastGood: lastGood ?? null };
}

export async function sourceStatuses(): Promise<SourceStatus[]> {
  return plain(await db()`select * from source_status order by kind, ok, name`);
}

export async function favorites(): Promise<Favorite[]> {
  return plain(await db()`select * from favorites order by created_at desc limit 300`);
}

export async function favoriteRefs(): Promise<string[]> {
  const rows = await db()<{ ref_id: string }[]>`select ref_id from favorites where ref_id is not null`;
  return rows.map((r) => r.ref_id);
}

export async function searchNews(q: string): Promise<NewsItem[]> {
  const term = `%${q.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
  return plain(await db()`select distinct on (lower(title)) *, edition_date::text as edition_date from news_items
    where title ilike ${term} or summary ilike ${term} or category ilike ${term}
    order by lower(title), created_at desc limit 40`);
}
