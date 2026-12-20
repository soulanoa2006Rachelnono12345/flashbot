import type { Article } from "./rss";
import { normalizeTokens } from "./text";
import { FOCUS_TOPICS, normalizeForMatch } from "../sources";

export type Cluster = {
  id: number;
  articles: Article[];
  outlets: string[];
  score: number;
  newest: string | null;
  lang: Set<"fr" | "en">;
};

function similar(a: Set<string>, b: Set<string>): boolean {
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  if (inter < 2) return false;
  const minLen = Math.min(a.size, b.size);
  const union = a.size + b.size - inter;
  return (inter >= 3 && inter / minLen >= 0.5) || inter / union >= 0.4;
}

/** Groups articles about the same event, then scores each group for "creator interest". */
export function clusterArticles(articles: Article[], now = Date.now()): Cluster[] {
  // de-duplicate exact URLs and identical titles
  const seen = new Set<string>();
  const uniq = articles.filter((a) => {
    const k = a.url.split("?")[0] + "|" + a.title.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  uniq.sort((a, b) => b.weight - a.weight);

  const groups: { tokens: Set<string>[]; articles: Article[] }[] = [];
  for (const art of uniq) {
    const tk = new Set(normalizeTokens(art.title + " " + art.summary.slice(0, 120)));
    const titleTk = new Set(normalizeTokens(art.title));
    if (titleTk.size === 0) continue;
    const g = groups.find((g) => g.tokens.some((t) => similar(t, titleTk) || similar(t, tk)));
    if (g) {
      g.articles.push(art);
      g.tokens.push(titleTk);
    } else groups.push({ tokens: [titleTk], articles: [art] });
  }

  return groups
    .map((g, i) => {
      const byOutlet = new Map<string, number>();
      for (const a of g.articles) byOutlet.set(a.sourceName, Math.max(byOutlet.get(a.sourceName) ?? 0, a.weight));
      const weightSum = [...byOutlet.values()].reduce((s, w) => s + w, 0);
      const dates = g.articles.map((a) => a.publishedAt).filter(Boolean) as string[];
      const newest = dates.sort().at(-1) ?? null;
      const hours = newest ? (now - new Date(newest).getTime()) / 3.6e6 : 24;
      const lang = new Set(g.articles.map((a) => a.lang));
      const text = normalizeForMatch(g.articles.slice(0, 6).map((a) => a.title).join(" "));
      const focus = FOCUS_TOPICS.some((f) => f.re.test(text)) ? 4 : 0;
      const score =
        focus + weightSum * 2 + (byOutlet.size >= 3 ? 2 : 0) + Math.max(0, 3 - hours / 8) + (lang.has("fr") ? 1 : 0) + (lang.size > 1 ? 1 : 0);
      return { id: i, articles: g.articles, outlets: [...byOutlet.keys()], score: Math.round(score * 10) / 10, newest, lang };
    })
    .sort((a, b) => b.score - a.score)
    .map((c, i) => ({ ...c, id: i }));
}
