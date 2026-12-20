import "server-only";
import { db } from "./db";
import { editionDate, env } from "./env";
import { isExcluded, normalizeForMatch, NEWS_SOURCES, TREND_SOURCES, type Category, type TrendSourceId } from "./sources";
import { fetchFeed, type Article } from "./collect/rss";
import { clusterArticles, type Cluster } from "./collect/cluster";
import { errorMessage, fetchText } from "./collect/http";
import { dailymotionFun, googleTrends, youtubeComedy, type Signal, type VideoSignal } from "./collect/signals";
import { aiConfigured, selectNews, writeHooks, TONES } from "./ai";
import { truncate } from "./collect/text";
import { subjectOf, writeLocalHooks, writeLocalHooksFor } from "./hooks-local";

export type Part = "news" | "trends" | "hooks";
type RunError = { part: string; source?: string; message: string };

const FRESH_HOURS = 36;

/** Source health is informative only: a slow or failed write must not hold up the run. */
async function setSourceStatus(...args: Parameters<typeof writeSourceStatus>) {
  await withTimeout(writeSourceStatus(...args), 10000, "État des sources").catch(() => {});
}

async function writeSourceStatus(id: string, name: string, kind: "news" | "trend", result: { ok: true; count: number } | { ok: false; error: string }) {
  const sql = db();
  if (result.ok) {
    await sql`insert into source_status (source_id, name, kind, ok, last_count, last_ok_at, updated_at)
      values (${id}, ${name}, ${kind}, true, ${result.count}, now(), now())
      on conflict (source_id) do update set name = excluded.name, ok = true, last_count = excluded.last_count, last_ok_at = now(), updated_at = now()`;
  } else {
    await sql`insert into source_status (source_id, name, kind, ok, last_error, last_error_at, updated_at)
      values (${id}, ${name}, ${kind}, false, ${result.error}, now(), now())
      on conflict (source_id) do update set name = excluded.name, ok = false, last_error = excluded.last_error, last_error_at = now(), updated_at = now()`;
  }
}

// ───────────── RUN TRACKING ─────────────

/** Rejects if the promise takes longer than ms, so a stuck step can never block a run forever. */
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<T>((_, reject) => { t = setTimeout(() => reject(new Error(`${label} : bloqué plus de ${Math.round(ms / 1000)} s`)), ms); }),
  ]).finally(() => clearTimeout(t));
}

/** Records the step a run is at (visible on the Status page), without ever failing the run. */
async function stage(runId: string, part: string, step: string) {
  try {
    await withTimeout(db()`update runs set stats = stats || ${db().json({ [`stage_${part}`]: step } as never)} where id = ${runId}`, 8000, "suivi");
  } catch {
    /* tracking only */
  }
}

// ───────────── NEWS ─────────────

async function collectArticles(runId: string, errors: RunError[]): Promise<{ articles: Article[]; newCount: number }> {
  const sql = db();
  const results = await Promise.allSettled(NEWS_SOURCES.map((s) => fetchFeed(s)));
  const all: Article[] = [];
  await Promise.all(
    results.map(async (r, i) => {
      const s = NEWS_SOURCES[i];
      if (r.status === "fulfilled") {
        all.push(...r.value);
        await setSourceStatus(s.id, s.name, "news", { ok: true, count: r.value.length });
      } else {
        const message = errorMessage(r.reason);
        errors.push({ part: "news", source: s.name, message });
        await setSourceStatus(s.id, s.name, "news", { ok: false, error: message });
      }
    }),
  );
  if (all.length === 0) return { articles: [], newCount: 0 };
  await stage(runId, "news", `archivage de ${all.length} articles`);

  // Remember every article: first_seen_at tells "new since last refresh" and dates undated items.
  const rows = all.map((a) => ({
    url: a.url, source_id: a.sourceId, source_name: a.sourceName, title: a.title,
    summary: a.summary || null, image_url: a.image, published_at: a.publishedAt,
  }));
  let newCount = all.length;
  const firstSeen = new Map<string, number>();
  try {
    let inserted = 0;
    for (let i = 0; i < rows.length; i += 400) {
      const chunk = rows.slice(i, i + 400);
      const r = await withTimeout(sql`insert into articles ${sql(chunk, "url", "source_id", "source_name", "title", "summary", "image_url", "published_at")}
        on conflict (url) do nothing returning url`, 30000, "Archivage des articles");
      inserted += r.length;
    }
    newCount = inserted;
    const seen = await withTimeout(sql<{ url: string; first_seen_at: Date }[]>`select url, first_seen_at from articles where url = any(${all.map((a) => a.url)})`, 20000, "Lecture des articles");
    for (const r of seen) firstSeen.set(r.url, r.first_seen_at.getTime());
  } catch (e) {
    errors.push({ part: "news", source: "Archivage des articles", message: errorMessage(e) });
  }

  const cutoff = Date.now() - FRESH_HOURS * 3.6e6;
  const fresh = all.filter((a) => {
    if (isExcluded(`${a.title} ${a.summary}`)) return false;
    const t = a.publishedAt ? new Date(a.publishedAt).getTime() : firstSeen.get(a.url) ?? Date.now();
    return t >= cutoff && t <= Date.now() + 3.6e6;
  });
  return { articles: fresh, newCount };
}

function sourcesOf(c: Cluster) {
  // direct outlet links first, aggregator links last; one link per outlet
  const sorted = [...c.articles].sort((a, b) => Number(a.url.includes("news.google.com")) - Number(b.url.includes("news.google.com")) || b.weight - a.weight);
  const byOutlet = new Map<string, { name: string; url: string; published_at: string | null }>();
  for (const a of sorted) if (!byOutlet.has(a.sourceName)) byOutlet.set(a.sourceName, { name: a.sourceName, url: a.url, published_at: a.publishedAt });
  return [...byOutlet.values()].slice(0, 8);
}

async function ogImage(url: string): Promise<string | null> {
  if (url.includes("news.google.com")) return null;
  try {
    const html = (await fetchText(url, { timeoutMs: 4000 })).slice(0, 200_000);
    const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/i) ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
    return m && /^https:\/\//.test(m[1]) ? m[1] : null;
  } catch {
    return null;
  }
}

function guessCategory(c: Cluster): Category {
  const cat = c.articles.find((a) => a.category)?.category;
  return (cat as Category) ?? "société";
}

async function runNews(runId: string, errors: RunError[], stats: Record<string, unknown>) {
  await stage(runId, "news", "lecture des sources");
  const { articles, newCount } = await collectArticles(runId, errors);
  stats.articles = articles.length;
  stats.newArticles = newCount;
  if (articles.length === 0) throw new Error("Aucun article récupéré : toutes les sources ont échoué");
  const clusters = clusterArticles(articles).slice(0, 60);
  stats.clusters = clusters.length;
  const byId = new Map(clusters.map((c) => [c.id, c]));

  type Row = {
    title: string; category: string; summary: string; facts: string[]; claims: { who: string; what: string }[];
    analysis: string | null; status: string; why_video: string | null; angle: string | null; virality: string | null;
    virality_reason: string | null; priority: boolean; clusters: Cluster[]; ai: boolean;
  };
  let rows: Row[] = [];
  if (aiConfigured()) {
    try {
      const picked = await selectNews(clusters, editionDate());
      rows = picked.map((p) => ({ ...p, clusters: p.cluster_ids.map((id) => byId.get(id)).filter((c): c is Cluster => Boolean(c)), ai: true }));
    } catch (e) {
      errors.push({ part: "news", source: "Claude", message: errorMessage(e) });
    }
  } else {
    errors.push({ part: "news", source: "Claude", message: "ANTHROPIC_API_KEY absente : sélection automatique sans analyse IA" });
  }
  if (rows.length === 0) {
    // Heuristic fallback: real articles, ranked by coverage, without editorial analysis.
    rows = clusters.slice(0, 10).map((c) => {
      const lead = c.articles.find((a) => a.summary) ?? c.articles[0];
      return {
        title: c.articles[0].title, category: guessCategory(c), summary: lead.summary || c.articles[0].title,
        facts: [], claims: [], analysis: null, status: c.outlets.length >= 2 ? "confirmé" : "en développement",
        why_video: null, angle: null, virality: null, virality_reason: null, priority: false, clusters: [c], ai: false,
      };
    });
  }

  const sql = db();
  const today = editionDate();
  await stage(runId, "news", "images");
  const prepared = await Promise.all(
    rows.map(async (r, i) => {
      const arts = r.clusters.flatMap((c) => c.articles);
      const sources = r.clusters.flatMap(sourcesOf).filter((s, j, arr) => arr.findIndex((x) => x.name === s.name) === j).slice(0, 8);
      let image = arts.find((a) => a.image)?.image ?? null;
      if (!image && sources[0]) image = await ogImage(sources[0].url);
      const dates = arts.map((a) => a.publishedAt).filter(Boolean).sort() as string[];
      return {
        run_id: runId, edition_date: today, rank: i + 1, title: truncate(r.title, 200), category: r.category, image_url: image,
        summary: r.summary, facts: sql.json(r.facts), claims: sql.json(r.claims), analysis: r.analysis, status: r.status,
        why_video: r.why_video, angle: r.angle, virality: r.virality, virality_reason: r.virality_reason, priority: r.priority,
        sources: sql.json(sources), published_at: dates[0] ?? null, ai: r.ai,
      };
    }),
  );
  await stage(runId, "news", "enregistrement");
  await withTimeout(sql`insert into news_items ${sql(prepared)}`, 30000, "Enregistrement des actualités");
  stats.newsItems = prepared.length;
}

// ───────────── TRENDS ─────────────

const SPORT =
  /\b(match|matchs|ligue ?1|ligue des champions|champions league|premier league|liga|serie a|bundesliga|coupe de france|mercato|psg|om|ol|losc|asse|fc|real madrid|barcelone|barca|arsenal|chelsea|liverpool|juventus|nba|nfl|tennis|atp|wta|rugby|top 14|handball|basket|f1|formule 1|grand prix|moto ?gp|cyclisme|biathlon|ski|boxe|ufc|euro feminin|mondial|jo|vs|athletisme|supercoupe|coupe|championnat|finale|ballon d.or|transfert|entraineur|selectionneur|marathon|natation|judo|golf|olympique)\b|\s[–-]\s/;

const SIGNAL_PLATFORM: Partial<Record<TrendSourceId, string>> = {
  tiktok: "TikTok", news: "Actu qui buzz", "google-trends": "Recherches Google", wikipedia: "Wikipédia", "reddit-tiktok": "TikTok · via Reddit", "reddit-funny": "Reddit", dailymotion: "Dailymotion", youtube: "YouTube",
};
const SIGNAL_WHY: Partial<Record<TrendSourceId, string>> = {
  "google-trends": "Recherche qui explose en France aujourd'hui.",
  tiktok: "Hashtag en forte hausse sur TikTok en France.",
  wikipedia: "Une des pages les plus lues en France hier : tout le monde cherche à comprendre.",
};

function interleave<T>(lists: T[][], max: number, key: (x: T) => string): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  const queues = lists.map((l) => [...l]);
  while (out.length < max && queues.some((q) => q.length)) {
    for (const q of queues) {
      const x = q.shift();
      if (!x) continue;
      const k = key(x);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(x);
      if (out.length >= max) break;
    }
  }
  return out;
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** TREND = 10 trending subjects (what France searches and reads) + 10 trending funny videos. */
async function runTrends(runId: string, errors: RunError[], stats: Record<string, unknown>) {
  const collectors: [TrendSourceId, () => Promise<VideoSignal[]>][] = [
    ["google-trends", googleTrends],
    ["dailymotion", dailymotionFun],
  ];
  if (env.youtubeKey()) collectors.push(["youtube", youtubeComedy]);
  await stage(runId, "trends", "lecture des signaux");
  const results = await Promise.allSettled(collectors.map(([, fn]) => fn()));
  const by: Partial<Record<TrendSourceId, VideoSignal[]>> = {};
  const signals: Signal[] = [];
  await Promise.all(
    results.map(async (r, i) => {
      const id = collectors[i][0];
      const name = TREND_SOURCES.find((x) => x.id === id)!.name;
      if (r.status === "fulfilled") {
        const ok = r.value.filter((x) => x.label && !isExcluded(`${x.label} ${x.detail ?? ""}`));
        by[id] = ok;
        signals.push(...ok.slice(0, 15));
        await setSourceStatus(id, name, "trend", { ok: true, count: r.value.length });
      } else {
        const message = errorMessage(r.reason);
        errors.push({ part: "trends", source: name, message });
        await setSourceStatus(id, name, "trend", { ok: false, error: message });
      }
    }),
  );
  stats.signals = signals;

  const notSport = (x: Signal) => !SPORT.test(normalizeForMatch(`${x.label} ${x.detail ?? ""}`));
  // The day's most covered stories (outside sport) complete the subjects, with their headline as explanation.
  const buzz: Signal[] = (
    await db()<{ title: string; category: string; sources: { name: string; url: string }[] }[]>`
      select title, category, sources from news_items where run_id = (select run_id from news_items order by created_at desc limit 1) order by rank`
  )
    .map((n) => ({ source: "news" as TrendSourceId, label: subjectOf(n.title), detail: n.sources.length > 1 ? `${n.sources.length} médias en parlent aujourd'hui.` : undefined, url: n.sources[0]?.url, metric: undefined, at: new Date().toISOString() }))
    .filter(notSport);
  const tiktok = (by.tiktok ?? []).filter(notSport);
  const google = (by["google-trends"] ?? []).filter(notSport);
  const subjects = interleave([tiktok, google, buzz], 10, (x) => normalizeForMatch(x.label));
  const videos = interleave([by.youtube ?? [], by.dailymotion ?? []], 10, (x) => x.url ?? x.label);
  if (subjects.length === 0 && videos.length === 0) throw new Error("Aucune source de tendance n'a répondu");

  const sql = db();
  const today = editionDate();
  const freshness = (x: Signal) => (x.at && Date.now() - new Date(x.at).getTime() < 48 * 3.6e6 ? "vérifiée" : x.at ? "probable" : "non vérifiable");
  const evidence = (x: Signal) => sql.json([{ label: `${TREND_SOURCES.find((t) => t.id === x.source)?.name ?? x.source}${x.metric ? ` · ${x.metric}` : ""}`, url: x.url ?? null }]);
  const rows = [
    ...subjects.map((x, i) => ({
      run_id: runId, edition_date: today, rank: i + 1, kind: "sujet", name: cap(x.label),
      description: x.detail ?? SIGNAL_WHY[x.source] ?? "", platform: SIGNAL_PLATFORM[x.source] ?? x.source, why_now: SIGNAL_WHY[x.source] ?? null,
      format_example: null, adaptation: null, example_url: x.url ?? null, image_url: null,
      evidence: evidence(x), freshness: freshness(x), evolution: x.metric ?? null, ai: false,
    })),
    ...videos.map((x, i) => ({
      run_id: runId, edition_date: today, rank: i + 1, kind: "video", name: x.label,
      description: x.channel ? `Par ${x.channel}` : "", platform: SIGNAL_PLATFORM[x.source] ?? x.source, why_now: null,
      format_example: null, adaptation: null, example_url: x.url ?? null, image_url: x.image ?? null,
      evidence: evidence(x), freshness: freshness(x), evolution: x.metric ?? null, ai: false,
    })),
  ];
  await stage(runId, "trends", "enregistrement");
  await withTimeout(sql`insert into trends ${sql(rows)}`, 30000, "Enregistrement des tendances");
  stats.trends = subjects.length;
  stats.videos = videos.length;
}

// ───────────── HOOKS ─────────────

/** Five hooks in the chosen tone: on the day's news, or all on one chosen article (newsId). */
export async function generateHookBatch(tone: string = "pertinence", newsId?: string): Promise<{ batchId: string; count: number; ai: boolean }> {
  const sql = db();
  const safeTone = ((TONES as readonly string[]).includes(tone) ? tone : "pertinence") as (typeof TONES)[number];
  const news = await sql<{ id: string; title: string; summary: string; facts: string[]; status: string; category: string; sources: { name: string }[] }[]>`
    select id, title, summary, facts, status, category, sources from news_items
    where ${newsId ? sql`id = ${newsId}` : sql`run_id = (select run_id from news_items order by created_at desc limit 1)`} order by rank limit 10`;
  if (newsId && news.length === 0) {
    // The article may be gone from the database: use the snapshot kept with the favorite.
    const [fav] = await sql<{ payload: (typeof news)[number] }[]>`select payload from favorites where kind = 'news' and ref_id = ${newsId}`;
    if (fav) news.push({ ...fav.payload, id: newsId, facts: fav.payload.facts ?? [], sources: fav.payload.sources ?? [] });
  }
  if (news.length === 0) throw new Error(newsId ? "Article introuvable" : "Aucune actualité disponible pour générer des hooks");
  const avoid = (await sql<{ text: string }[]>`select text from hooks order by created_at desc limit 15`).map((r) => r.text);

  let rows: { text: string; technique: string; news_item_id: string | null; topic: string | null }[] = [];
  let ai = false;
  if (aiConfigured()) {
    try {
      const hooks = await writeHooks(news, safeTone, avoid);
      rows = hooks.map((h) => ({ text: h.text, technique: h.technique, news_item_id: news[h.news_index]?.id ?? null, topic: news[h.news_index]?.title ?? null }));
      ai = true;
    } catch (e) {
      console.error("[hooks] AI failed, using templates", e);
    }
  }
  if (rows.length === 0) {
    rows = (newsId ? writeLocalHooksFor(news[0], safeTone, avoid) : writeLocalHooks(news, safeTone, avoid)).map((h) => ({ text: h.text, technique: h.technique, news_item_id: h.news.id, topic: h.news.title }));
  }
  if (rows.length === 0) throw new Error("Pas assez d'actualités adaptées à ce ton : essayez un autre ton");
  const batchId = crypto.randomUUID();
  await sql`insert into hooks ${sql(rows.map((r, i) => ({ ...r, batch_id: batchId, position: i, tone: safeTone })))}`;
  return { batchId, count: rows.length, ai };
}

// ───────────── ORCHESTRATION ─────────────

export class RefreshBusyError extends Error {}

/** Takes the refresh lock and records the run. Throws RefreshBusyError if one is running. */
let schemaChecked = false;
/** Adds columns introduced after v1, so an existing database keeps working without a manual migration. */
async function ensureSchema() {
  if (schemaChecked) return;
  const sql = db();
  await sql`alter table trends add column if not exists ai boolean not null default true`;
  await sql`alter table hooks add column if not exists position int not null default 0`;
  await sql`alter table trends add column if not exists kind text not null default 'sujet'`;
  await sql`alter table trends add column if not exists image_url text`;
  schemaChecked = true;
}

export async function startRun(trigger: "cron" | "manual", parts: Part[]): Promise<string> {
  const sql = db();
  await ensureSchema().catch(() => {});
  // A run older than the 5-min function limit is dead: release its lock.
  await sql`update runs set status = 'error', finished_at = now(), errors = '[{"part":"run","message":"Interrompue (délai dépassé)"}]'::jsonb
    where status = 'running' and started_at < now() - interval '6 minutes'`;
  let run: { id: string };
  try {
    [run] = await sql<{ id: string }[]>`insert into runs (trigger, parts) values (${trigger}, ${parts}) returning id`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new RefreshBusyError("Une actualisation est déjà en cours");
    throw e;
  }
  return run.id;
}

export async function runRefresh(trigger: "cron" | "manual", parts: Part[] = ["news", "trends", "hooks"]) {
  return executeRun(await startRun(trigger, parts), parts);
}

/** Does the work of a run started with startRun. Never leaves the run marked "running". */
export async function executeRun(runId: string, parts: Part[] = ["news", "trends", "hooks"]) {
  const sql = db();
  const run = { id: runId };
  const errors: RunError[] = [];
  const stats: Record<string, unknown> = {};
  const failed: Part[] = [];

  const guard = (part: Part, p: Promise<void>) =>
    p.catch((e) => {
      failed.push(part);
      errors.push({ part, message: errorMessage(e) });
    });

  let status = "error";
  try {
    // News first: trending subjects reuse the day's most covered stories.
    if (parts.includes("news")) await guard("news", withTimeout(runNews(run.id, errors, stats), 150_000, "Actualités"));
    if (parts.includes("trends")) await guard("trends", withTimeout(runTrends(run.id, errors, stats), 90_000, "Tendances"));
    if (parts.includes("hooks") && !failed.includes("news")) {
      await guard("hooks", withTimeout(generateHookBatch().then((r) => void (stats.hooks = r.count)), 90_000, "Hooks"));
    }
    status = failed.length === parts.length ? "error" : failed.length || errors.length ? "partial" : "success";
  } catch (e) {
    errors.push({ part: "run", message: errorMessage(e) });
  } finally {
    await withTimeout(sql`update runs set status = ${status}, finished_at = now(), stats = ${sql.json(stats as never)}, errors = ${sql.json(errors)} where id = ${run.id}`, 20000, "Fin de collecte");
  }

  // housekeeping (never blocks the result)
  await withTimeout(
    Promise.all([
      sql`delete from articles where first_seen_at < now() - interval '14 days'`,
      sql`delete from runs where started_at < now() - interval '90 days'`,
    ]),
    15000,
    "Nettoyage",
  ).catch(() => {});

  return { runId: run.id, status, errors, stats: { ...stats, signals: undefined } };
}
