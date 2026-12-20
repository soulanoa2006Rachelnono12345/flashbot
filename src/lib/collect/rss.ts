import "server-only";
import { XMLParser } from "fast-xml-parser";
import { fetchText } from "./http";
import { decodeEntities, stripHtml, truncate } from "./text";
import type { NewsSource } from "../sources";

export type Article = {
  url: string;
  title: string;
  summary: string;
  image: string | null;
  publishedAt: string | null; // ISO
  sourceId: string;
  sourceName: string; // the real outlet
  lang: "fr" | "en";
  weight: number;
  category?: string;
  feedCategories: string[];
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  cdataPropName: "#cdata",
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => ["item", "entry", "media:content", "media:thumbnail", "category", "link", "enclosure"].includes(name),
});

type Node = Record<string, unknown> | string | number | undefined | null;

function text(n: unknown): string {
  if (n == null) return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return text(n[0]);
  if (typeof n === "object") {
    const o = n as Record<string, unknown>;
    return text(o["#cdata"] ?? o["#text"] ?? "");
  }
  return "";
}

function attr(n: unknown, a: string): string | undefined {
  if (n && typeof n === "object" && !Array.isArray(n)) {
    const v = (n as Record<string, unknown>)[`@${a}`];
    return typeof v === "string" ? v : undefined;
  }
  return undefined;
}

function firstImage(item: Record<string, unknown>, html: string): string | null {
  const candidates: unknown[] = [
    ...((item["media:content"] as unknown[]) ?? []),
    ...((item["media:thumbnail"] as unknown[]) ?? []),
    ...((item["enclosure"] as unknown[]) ?? []),
  ];
  const mg = item["media:group"] as Record<string, unknown> | undefined;
  if (mg) candidates.push(...((mg["media:content"] as unknown[]) ?? []), ...((mg["media:thumbnail"] as unknown[]) ?? []));
  let best: { url: string; w: number } | null = null;
  for (const c of candidates) {
    const url = attr(c, "url");
    const type = attr(c, "type") ?? attr(c, "medium") ?? "image";
    if (!url || !/image/.test(type) && !/\.(jpe?g|png|webp)/i.test(url)) continue;
    const w = Number(attr(c, "width") ?? 0);
    if (!best || w > best.w) best = { url, w };
  }
  if (best) return best.url;
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? decodeEntities(m[1]) : null;
}

function toIso(s: string): string | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function parseFeed(xml: string, src: NewsSource): Article[] {
  const doc = parser.parse(xml) as Record<string, Node>;
  const rss = doc.rss as Record<string, unknown> | undefined;
  const channel = (rss?.channel ?? (doc["rdf:RDF"] as Record<string, unknown>)) as Record<string, unknown> | undefined;
  const items = ((channel?.item ?? (doc["rdf:RDF"] as Record<string, unknown> | undefined)?.item) as Record<string, unknown>[]) ??
    ((doc.feed as Record<string, unknown> | undefined)?.entry as Record<string, unknown>[]) ??
    [];
  const out: Article[] = [];
  for (const it of items.slice(0, 60)) {
    let title = stripHtml(text(it.title));
    // link: RSS <link>text</link> or Atom <link href="">
    let url = "";
    const links = it.link as unknown[] | undefined;
    if (links?.length) {
      const alt = links.find((l) => attr(l, "rel") === undefined || attr(l, "rel") === "alternate") ?? links[0];
      url = attr(alt, "href") ?? text(alt);
    }
    if (!url) url = text(it.guid);
    url = url.trim().replace(/[\s\u0000-\u001F]/g, "");
    if (!title || !/^https?:\/\//.test(url)) continue;

    const rawHtml = text(it["content:encoded"]) || text(it.description) || text(it.summary) || text(it.content);
    let summary = stripHtml(rawHtml);
    let sourceName = src.name;
    if (src.aggregator) {
      const s = it.source;
      const outlet = text(s);
      if (outlet) sourceName = truncate(outlet, 80);
      // Google News titles end with " - Outlet"
      const dash = title.lastIndexOf(" - ");
      if (dash > 20) {
        if (!outlet) sourceName = title.slice(dash + 3);
        title = title.slice(0, dash);
      }
      // Google News descriptions only repeat the title(s)
      if (summary.startsWith(title.slice(0, 30))) summary = "";
    }
    const cats = ((it.category as unknown[]) ?? []).map(text).filter(Boolean).slice(0, 5);
    out.push({
      url,
      title: truncate(title, 220),
      summary: truncate(summary, 600),
      image: firstImage(it, rawHtml),
      publishedAt: toIso(text(it.pubDate) || text(it.published) || text(it.updated) || text(it["dc:date"])),
      sourceId: src.id,
      sourceName,
      lang: src.lang,
      weight: src.weight ?? 1,
      category: src.category,
      feedCategories: cats,
    });
  }
  return out;
}

export async function fetchFeed(src: NewsSource): Promise<Article[]> {
  const xml = await fetchText(src.url, { timeoutMs: 10000 });
  return parseFeed(xml, src);
}
