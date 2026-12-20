import "server-only";
import { XMLParser } from "fast-xml-parser";
import { fetchJson, fetchText } from "./http";
import { looksEnglish, stripHtml, truncate } from "./text";
import { env } from "../env";
import type { TrendSourceId } from "../sources";

/** A raw, verifiable signal of what people are looking at right now. */
export type Signal = {
  source: TrendSourceId;
  label: string;
  detail?: string;
  url?: string;
  metric?: string; // e.g. "200 k+ recherches", "12 345 vues"
  at?: string; // ISO date of the signal when known
};

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", isArray: (n) => ["item", "ht:news_item"].includes(n) });

export async function googleTrends(): Promise<Signal[]> {
  const body = await fetchText("https://trends.google.com/trending/rss?geo=FR");
  const doc = xml.parse(body) as { rss?: { channel?: { item?: Record<string, unknown>[] } } };
  return (doc.rss?.channel?.item ?? []).slice(0, 25).map((it) => {
    const news = (it["ht:news_item"] as Record<string, unknown>[] | undefined)?.[0];
    return {
      source: "google-trends" as const,
      label: String(it.title ?? ""),
      metric: it["ht:approx_traffic"] ? `${it["ht:approx_traffic"]} recherches` : undefined,
      detail: news ? truncate(stripHtml(String(news["ht:news_item_title"] ?? "")), 200) : undefined,
      url: news ? String(news["ht:news_item_url"] ?? "") || undefined : undefined,
      at: it.pubDate ? new Date(String(it.pubDate)).toISOString() : undefined,
    };
  });
}

export async function wikipediaTop(): Promise<Signal[]> {
  // Yesterday (UTC) is the latest complete day
  const d = new Date(Date.now() - 864e5);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  type R = { items: { articles: { article: string; views: number; rank: number }[] }[] };
  const r = await fetchJson<R>(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/fr.wikipedia/all-access/${y}/${m}/${day}`, {
    headers: { "Api-User-Agent": "Flashbot/1.0 (personal trend monitor)" },
  });
  return (r.items?.[0]?.articles ?? [])
    .filter((a) => !/^(Spécial|Special|Wikipédia|Portail|Fichier|Aide|Catégorie):/.test(a.article) && a.article !== "Accueil")
    .slice(0, 25)
    .map((a) => ({
      source: "wikipedia" as const,
      label: a.article.replace(/_/g, " "),
      metric: `${a.views.toLocaleString("fr-FR")} vues hier`,
      url: `https://fr.wikipedia.org/wiki/${encodeURIComponent(a.article)}`,
      at: new Date(`${y}-${m}-${day}T23:59:00Z`).toISOString(),
    }));
}

export async function reddit(sub: string, id: TrendSourceId): Promise<Signal[]> {
  type R = { data: { children: { data: { title: string; permalink: string; ups: number; num_comments: number; created_utc: number; url?: string } }[] } };
  const r = await fetchJson<R>(`https://www.reddit.com/r/${sub}/top.json?t=day&limit=20&raw_json=1`);
  return r.data.children.map(({ data }) => ({
    source: id,
    label: truncate(data.title, 200),
    metric: `${data.ups} votes · ${data.num_comments} commentaires`,
    url: `https://www.reddit.com${data.permalink}`,
    at: new Date(data.created_utc * 1000).toISOString(),
  }));
}

export async function youtubeTrending(): Promise<Signal[]> {
  const key = env.youtubeKey();
  if (!key) throw new Error("YOUTUBE_API_KEY non configurée (optionnel)");
  type R = { items: { id: string; snippet: { title: string; channelTitle: string; publishedAt: string }; statistics: { viewCount?: string } }[] };
  const r = await fetchJson<R>(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=FR&maxResults=25&key=${encodeURIComponent(key)}`,
  );
  return r.items.map((v) => ({
    source: "youtube" as const,
    label: truncate(v.snippet.title, 200),
    detail: v.snippet.channelTitle,
    metric: v.statistics.viewCount ? `${Number(v.statistics.viewCount).toLocaleString("fr-FR")} vues` : undefined,
    url: `https://www.youtube.com/watch?v=${v.id}`,
    at: v.snippet.publishedAt,
  }));
}

// ───────────── Funny videos ─────────────


export type VideoSignal = Signal & { image?: string; channel?: string };

/** Dailymotion's trending "fun" videos in France (public API, no key). */
export async function dailymotionFun(): Promise<VideoSignal[]> {
  type R = { list: { id: string; title: string; thumbnail_480_url?: string; views_total?: number; "owner.screenname"?: string; created_time?: number; url: string }[] };
  const fields = "id,title,thumbnail_480_url,views_total,owner.screenname,created_time,url";
  const [fr, lang] = await Promise.allSettled([
    fetchJson<R>(`https://api.dailymotion.com/videos?fields=${fields}&channel=fun&country=fr&sort=trending&limit=30`),
    fetchJson<R>(`https://api.dailymotion.com/videos?fields=${fields}&channel=fun&languages=fr&sort=trending&limit=30`),
  ]);
  // French-language videos first, then what is trending in France.
  const items = [...(lang.status === "fulfilled" ? lang.value.list : []), ...(fr.status === "fulfilled" ? fr.value.list : [])].filter((v) => !looksEnglish(v.title));
  if (!items.length && fr.status === "rejected") throw fr.reason;
  const seen = new Set<string>();
  const r = { list: items.filter((v) => !seen.has(v.id) && seen.add(v.id)) };
  return r.list.map((v) => ({
    source: "dailymotion" as const,
    label: truncate(stripHtml(v.title), 160),
    channel: v["owner.screenname"],
    metric: v.views_total ? `${v.views_total.toLocaleString("fr-FR")} vues` : undefined,
    url: v.url,
    image: v.thumbnail_480_url,
    at: v.created_time ? new Date(v.created_time * 1000).toISOString() : undefined,
  }));
}

/** Most shared TikTok-style clips of the day on Reddit (RSS: works where the JSON API is refused). */
export async function redditVideos(sub: string, id: TrendSourceId): Promise<VideoSignal[]> {
  const body = await fetchText(`https://www.reddit.com/r/${sub}/top/.rss?t=day&limit=25`, { headers: { "user-agent": "Mozilla/5.0 (Flashbot personal reader)" } });
  const doc = xml.parse(body) as { feed?: { entry?: Record<string, unknown>[] | Record<string, unknown> } };
  const entries = doc.feed?.entry ? (Array.isArray(doc.feed.entry) ? doc.feed.entry : [doc.feed.entry]) : [];
  return entries.slice(0, 25).map((e) => {
    const content = String((e.content as Record<string, unknown>)?.["#text"] ?? e.content ?? "");
    const img = content.match(/<img[^>]+src="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
    const link = e.link as Record<string, unknown> | undefined;
    return {
      source: id,
      label: truncate(stripHtml(String(e.title ?? "")), 160),
      channel: `r/${sub}`,
      url: String(link?.["@href"] ?? "") || undefined,
      image: img && /^https:\/\//.test(img) ? img : undefined,
      at: e.updated ? new Date(String(e.updated)).toISOString() : undefined,
    };
  });
}

/** YouTube's most popular comedy videos in France (optional free key: YOUTUBE_API_KEY). */
export async function youtubeComedy(): Promise<VideoSignal[]> {
  const key = env.youtubeKey();
  if (!key) throw new Error("YOUTUBE_API_KEY non configurée (optionnel)");
  type R = { items: { id: string; snippet: { title: string; channelTitle: string; publishedAt: string; thumbnails?: { high?: { url: string } } }; statistics: { viewCount?: string } }[] };
  const chart = (category: number) =>
    fetchJson<R>(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=FR&videoCategoryId=${category}&maxResults=25&key=${encodeURIComponent(key)}`);
  // 23 = Comedy; some regions have no comedy chart, then 24 = Entertainment.
  let r = await chart(23).catch(() => null);
  if (!r?.items?.length) r = await chart(24);
  return r.items.filter((v) => !looksEnglish(v.snippet.title)).map((v) => ({
    source: "youtube" as const,
    label: truncate(v.snippet.title, 160),
    channel: v.snippet.channelTitle,
    metric: v.statistics.viewCount ? `${Number(v.statistics.viewCount).toLocaleString("fr-FR")} vues` : undefined,
    url: `https://www.youtube.com/watch?v=${v.id}`,
    image: v.snippet.thumbnails?.high?.url,
    at: v.snippet.publishedAt,
  }));
}

/** Finds every array of objects holding `key` anywhere inside a JSON value. */
function findArrays(node: unknown, key: string, out: Record<string, unknown>[][] = []): Record<string, unknown>[][] {
  if (Array.isArray(node)) {
    if (node.length && node.every((x) => x && typeof x === "object" && key in (x as object))) out.push(node as Record<string, unknown>[]);
    for (const x of node) findArrays(x, key, out);
  } else if (node && typeof node === "object") {
    for (const v of Object.values(node)) findArrays(v, key, out);
  }
  return out;
}

/** Trending TikTok hashtags in France, read from the public TikTok Creative Center page. */
export async function tiktokHashtags(): Promise<Signal[]> {
  const html = await fetchText("https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/fr", {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "accept-language": "fr-FR,fr;q=0.9" },
  });
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Page TikTok sans données (format changé ?)");
  const data = JSON.parse(m[1]) as unknown;
  const list = findArrays(data, "hashtagName")[0] ?? findArrays(data, "hashtag_name")[0];
  if (!list?.length) throw new Error("Aucun hashtag trouvé dans la page TikTok");
  return list.slice(0, 20).map((h) => {
    const name = String(h.hashtagName ?? h.hashtag_name ?? "");
    const views = Number(h.videoViews ?? h.video_views ?? 0);
    const posts = Number(h.publishCnt ?? h.publish_cnt ?? 0);
    return {
      source: "tiktok" as const,
      label: `#${name}`,
      metric: views ? `${views.toLocaleString("fr-FR")} vues` : posts ? `${posts.toLocaleString("fr-FR")} publications` : undefined,
      url: `https://www.tiktok.com/tag/${encodeURIComponent(name)}`,
      at: new Date().toISOString(),
    };
  });
}
