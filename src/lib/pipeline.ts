import "server-only";
import { db } from "./db";
import { editionDate } from "./env";
import { CATEGORIES, CRYPTO_WATCHLIST, isExcluded, MARKET_WATCHLIST, NEWS_SOURCES, normalizeForMatch, URGENT_WORDS, type Category } from "./sources";
import { fetchFeed, type Article } from "./collect/rss";
import { clusterArticles, type Cluster } from "./collect/cluster";
import { classifyStory, isOffTopic } from "./collect/classify";
import { cryptoQuotes, marketQuotes, type Quote } from "./collect/market";
import { errorMessage, fetchText } from "./collect/http";
import { normalizeTokens, truncate } from "./collect/text";
import { aiConfigured, writeHooks } from "./ai";
import { extractNumbers, writeAngleHooks, type HookItem } from "./hooks-local";

/** A refresh collects the news and the market data together. */
export type Part = "news";
type RunError = { part: string; source?: string; message: string };

/** Only stories from the last 24 h are kept: the feed renews itself continuously. */
const FRESH_HOURS = 24;
/** At most this many stories per category; fewer when the day is quiet (no filler). */
const MAX_PER_CATEGORY = 8;

/** Source health is informative only: a slow or failed write must not hold up the run. */
async function setSourceStatus(...args: Parameters<typeof writeSourceStatus>) {
  await withTimeout(writeSourceStatus(...args), 10000, "État des sources").catch(() => {});
}

async function writeSourceStatus(id: string, name: string, kind: "news" | "trend" | "market", result: { ok: true; count: number } | { ok: false; error: string }) {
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
    if (isExcluded(`${a.title} ${a.summary}`) || isOffTopic(a.title)) return false;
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

const hoursAgo = (iso: string | null) => (iso ? (Date.now() - new Date(iso).getTime()) / 3.6e6 : 24);

function jaccard(a: Set<string>, b: Set<string>) {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

/** Quotes a story talks about (Nvidia, Bitcoin, CAC 40…), with their latest move. */
function linkedQuotes(text: string, quotes: Quote[]) {
  const t = normalizeForMatch(text);
  const symbols = [
    ...MARKET_WATCHLIST.filter((m) => m.match?.test(t)).map((m) => m.symbol),
    ...CRYPTO_WATCHLIST.filter((c) => c.match?.test(t)).map((c) => c.symbol),
  ];
  return quotes
    .filter((q) => symbols.includes(q.symbol) && q.changePct != null)
    .slice(0, 3)
    .map((q) => ({ symbol: q.symbol, name: q.name, changePct: Math.round(q.changePct! * 100) / 100, price: q.price, currency: q.currency, at: q.at }));
}

// ───────────── MARKETS ─────────────

async function runMarket(errors: RunError[], stats: Record<string, unknown>): Promise<Quote[]> {
  const [m, c] = await Promise.allSettled([marketQuotes(), cryptoQuotes()]);
  const quotes: Quote[] = [];
  if (m.status === "fulfilled") {
    quotes.push(...m.value.quotes);
    await setSourceStatus("yahoo", "Yahoo Finance (indices, actions, matières)", "market", { ok: true, count: m.value.quotes.length });
    if (m.value.failed.length) errors.push({ part: "market", source: "Yahoo Finance", message: `Cours indisponibles : ${m.value.failed.join(", ")}` });
  } else {
    errors.push({ part: "market", source: "Yahoo Finance", message: errorMessage(m.reason) });
    await setSourceStatus("yahoo", "Yahoo Finance (indices, actions, matières)", "market", { ok: false, error: errorMessage(m.reason) });
  }
  if (c.status === "fulfilled") {
    quotes.push(...c.value);
    await setSourceStatus("coingecko", "CoinGecko (cryptomonnaies)", "market", { ok: true, count: c.value.length });
  } else {
    errors.push({ part: "market", source: "CoinGecko", message: errorMessage(c.reason) });
    await setSourceStatus("coingecko", "CoinGecko (cryptomonnaies)", "market", { ok: false, error: errorMessage(c.reason) });
  }
  stats.quotes = quotes.length;
  if (quotes.length) {
    await withTimeout(db()`insert into market_snapshots (quotes) values (${db().json(quotes as never)})`, 15000, "Enregistrement des cours");
  }
  return quotes;
}

// ───────────── NEWS ─────────────

async function runNews(runId: string, errors: RunError[], stats: Record<string, unknown>, quotes: Quote[]) {
  await stage(runId, "news", "lecture des sources");
  const { articles, newCount } = await collectArticles(runId, errors);
  stats.articles = articles.length;
  stats.newArticles = newCount;
  if (articles.length === 0) throw new Error("Aucun article récupéré : toutes les sources ont échoué");

  await stage(runId, "news", "tri par catégorie");
  const clusters = clusterArticles(articles).slice(0, 400);
  stats.clusters = clusters.length;

  // Stories already shown more than 18 h ago: kept only if they have fresh developments.
  const sql = db();
  const older = await withTimeout(
    sql<{ title: string }[]>`select distinct title from news_items where created_at between now() - interval '4 days' and now() - interval '18 hours'`,
    15000,
    "Lecture de l'historique",
  ).catch(() => [] as { title: string }[]);
  const olderTokens = older.map((o) => new Set(normalizeTokens(o.title)));

  type Pick = { cluster: Cluster; category: Category; priority: boolean; score: number; newest: string | null };
  const byCat = new Map<Category, Pick[]>(CATEGORIES.map((c) => [c, []]));
  let repeats = 0;
  for (const c of clusters) {
    const category = classifyStory(c.articles);
    if (!category) continue;
    const age = hoursAgo(c.newest);
    const maxWeight = Math.max(...c.articles.map((a) => a.weight));
    // Quality bar: several outlets, or a reference outlet with a fresh story.
    if (c.outlets.length < 2 && !(maxWeight >= 1.3 && age <= 12)) continue;
    // English-only stories usually duplicate a French one: keep only major international/finance ones.
    if (!c.lang.has("fr") && !(c.outlets.length >= 3 && (category === "finances" || category === "international"))) continue;
    const tk = new Set(normalizeTokens(c.articles[0].title));
    if (age > 6 && olderTokens.some((o) => jaccard(o, tk) >= 0.5)) {
      repeats++;
      continue;
    }
    const text = normalizeForMatch(c.articles.slice(0, 5).map((a) => a.title).join(" "));
    const priority = age <= 3 && (c.outlets.length >= 4 || (URGENT_WORDS.test(text) && c.outlets.length >= 2));
    byCat.get(category)!.push({ cluster: c, category, priority, newest: c.newest, score: c.score + (priority ? 5 : 0) });
  }
  stats.repeatsSkipped = repeats;

  const picks = CATEGORIES.flatMap((cat) => byCat.get(cat)!.sort((a, b) => b.score - a.score).slice(0, MAX_PER_CATEGORY).map((p, i) => ({ ...p, rank: i + 1 })));
  stats.byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, picks.filter((p) => p.category === c).length]));
  if (picks.length === 0) throw new Error("Aucune actualité ne passe les critères de qualité pour l'instant");

  await stage(runId, "news", "images");
  const today = editionDate();
  const rows = await Promise.all(
    picks.map(async (p) => {
      const arts = p.cluster.articles;
      const lead = arts.find((a) => a.lang === "fr") ?? arts[0];
      const summarySrc = arts.find((a) => !a.url.includes("news.google.com") && a.summary.length > 40 && !a.summary.startsWith(a.title.slice(0, 30)));
      const sources = sourcesOf(p.cluster);
      let image = arts.find((a) => a.image)?.image ?? null;
      if (!image) {
        const direct = sources.find((s) => !s.url.includes("news.google.com"));
        if (direct) image = await ogImage(direct.url);
      }
      const dates = arts.map((a) => a.publishedAt).filter(Boolean).sort() as string[];
      const text = `${lead.title} ${summarySrc?.summary ?? ""}`;
      return {
        run_id: runId, edition_date: today, rank: p.rank, title: truncate(lead.title, 200), category: p.category, image_url: image,
        summary: summarySrc ? truncate(summarySrc.summary, 400) : "", facts: sql.json([]), claims: sql.json([]), analysis: null,
        status: p.cluster.outlets.length >= 2 ? "confirmé" : "en développement",
        why_video: null, angle: null, virality: null, virality_reason: null, priority: p.priority,
        sources: sql.json(sources), published_at: dates[0] ?? null, latest_at: dates.at(-1) ?? null, outlets: p.cluster.outlets.length,
        quotes: sql.json(p.category === "finances" ? linkedQuotes(text, quotes) : []), ai: false,
      };
    }),
  );
  await stage(runId, "news", "enregistrement");
  await withTimeout(sql`insert into news_items ${sql(rows)}`, 30000, "Enregistrement des actualités");
  stats.newsItems = rows.length;
}

// ───────────── HOOKS ─────────────

/** Five hooks, one per editorial angle, about one news item. */
export async function generateHooks(newsId: string): Promise<{ batchId: string; ai: boolean }> {
  const sql = db();
  let [item] = await sql<HookItem[]>`select id, title, summary, status, category, sources, latest_at, quotes from news_items where id = ${newsId}`;
  if (!item) {
    // The article may be gone from the feed: use the snapshot kept with the favourite.
    const [fav] = await sql<{ payload: HookItem }[]>`select payload from favorites where kind = 'news' and ref_id = ${newsId}`;
    if (fav) item = { ...fav.payload, id: newsId, sources: fav.payload.sources ?? [], quotes: fav.payload.quotes ?? [] };
  }
  if (!item) throw new Error("Article introuvable");
  const avoid = (await sql<{ text: string }[]>`select text from hooks where news_item_id = ${newsId} order by created_at desc limit 10`).map((r) => r.text);

  let hooks: { angle: string; text: string }[] = [];
  let ai = false;
  if (aiConfigured()) {
    try {
      hooks = await writeHooks(item, extractNumbers(item), avoid);
      ai = hooks.length === 5;
    } catch (e) {
      console.error("[hooks] AI failed, using templates", e);
    }
  }
  if (!ai) hooks = writeAngleHooks(item, avoid);
  const batchId = crypto.randomUUID();
  const exists = await sql`select 1 from news_items where id = ${newsId}`;
  await sql`insert into hooks ${sql(hooks.map((h, i) => ({
    batch_id: batchId, position: i, text: h.text, technique: h.angle, tone: ai ? "ia" : "modèles",
    news_item_id: exists.length ? newsId : null, topic: item.title,
  })))}`;
  return { batchId, ai };
}

// ───────────── ORCHESTRATION ─────────────

export class RefreshBusyError extends Error {}

let schemaChecked = false;
/** Adds what was introduced after v1, so an existing database keeps working without a manual migration. */
async function ensureSchema() {
  if (schemaChecked) return;
  const sql = db();
  await sql`alter table hooks add column if not exists position int not null default 0`;
  await sql`alter table news_items add column if not exists latest_at timestamptz`;
  await sql`alter table news_items add column if not exists outlets int not null default 1`;
  await sql`alter table news_items add column if not exists quotes jsonb not null default '[]'::jsonb`;
  await sql`create table if not exists market_snapshots (id uuid primary key default gen_random_uuid(), taken_at timestamptz not null default now(), quotes jsonb not null)`;
  await sql`alter table market_snapshots enable row level security`;
  schemaChecked = true;
}

/** Takes the refresh lock and records the run. Throws RefreshBusyError if one is running. */
export async function startRun(trigger: "cron" | "manual"): Promise<string> {
  const sql = db();
  await ensureSchema().catch((e) => console.error("[schema]", e));
  // A run older than the 5-min function limit is dead: release its lock.
  await sql`update runs set status = 'error', finished_at = now(), errors = '[{"part":"run","message":"Interrompue (délai dépassé)"}]'::jsonb
    where status = 'running' and started_at < now() - interval '6 minutes'`;
  try {
    const [run] = await sql<{ id: string }[]>`insert into runs (trigger, parts) values (${trigger}, ${["news", "market"]}) returning id`;
    return run.id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new RefreshBusyError("Une actualisation est déjà en cours");
    throw e;
  }
}

export async function runRefresh(trigger: "cron" | "manual") {
  return executeRun(await startRun(trigger));
}

/** Does the work of a run started with startRun. Never leaves the run marked "running". */
export async function executeRun(runId: string) {
  const sql = db();
  const errors: RunError[] = [];
  const stats: Record<string, unknown> = {};
  let status = "error";
  try {
    await stage(runId, "news", "cours de marché");
    const quotes = await withTimeout(runMarket(errors, stats), 30_000, "Marchés").catch((e) => {
      errors.push({ part: "market", message: errorMessage(e) });
      return [] as Quote[];
    });
    await withTimeout(runNews(runId, errors, stats, quotes), 150_000, "Actualités");
    status = errors.length ? "partial" : "success";
  } catch (e) {
    errors.push({ part: "news", message: errorMessage(e) });
  } finally {
    await withTimeout(sql`update runs set status = ${status}, finished_at = now(), stats = ${sql.json(stats as never)}, errors = ${sql.json(errors)} where id = ${runId}`, 20000, "Fin de collecte");
  }

  // housekeeping (never blocks the result)
  await withTimeout(
    Promise.all([
      sql`delete from articles where first_seen_at < now() - interval '14 days'`,
      sql`delete from market_snapshots where taken_at < now() - interval '3 days'`,
      sql`delete from runs where started_at < now() - interval '10 days' and id not in (select run_id from news_items where id in (select ref_id from favorites where ref_id is not null))`,
    ]),
    20000,
    "Nettoyage",
  ).catch(() => {});

  return { runId, status, errors, stats };
}
