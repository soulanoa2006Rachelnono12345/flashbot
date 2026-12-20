import "server-only";
import { XMLParser } from "fast-xml-parser";
import { fetchJson, fetchText } from "./http";
import { stripHtml, truncate } from "./text";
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
