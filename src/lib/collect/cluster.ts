import type { Article } from "./rss";
import { normalizeTokens } from "./text";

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

  return mergeRelated(groups)
    .map((g, i) => {
      const byOutlet = new Map<string, number>();
      for (const a of g.articles) byOutlet.set(a.sourceName, Math.max(byOutlet.get(a.sourceName) ?? 0, a.weight));
      const weightSum = [...byOutlet.values()].reduce((s, w) => s + w, 0);
      const dates = g.articles.map((a) => a.publishedAt).filter(Boolean) as string[];
      const newest = dates.sort().at(-1) ?? null;
      const hours = newest ? (now - new Date(newest).getTime()) / 3.6e6 : 24;
      const lang = new Set(g.articles.map((a) => a.lang));
      const score =
        weightSum * 2 + (byOutlet.size >= 3 ? 2 : 0) + Math.max(0, 4 - hours / 4) + (lang.has("fr") ? 1 : 0) + (lang.size > 1 ? 1 : 0);
      return { id: i, articles: g.articles, outlets: [...byOutlet.keys()], score: Math.round(score * 10) / 10, newest, lang };
    })
    .sort((a, b) => b.score - a.score)
    .map((c, i) => ({ ...c, id: i }));
}


// Pairs of words too common to identify one story on their own.
const GENERIC_PAIRS = new Set([
  "senat americain", "assemblee nationale", "premier ministre", "union europeenne", "etats unis", "maison blanche", "wall street",
  "banque centrale", "president americain", "gouvernement francais", "garde vue", "mis examen", "ans prison", "cour assises",
  "tribunal correctionnel", "conseil ministres", "ministre interieur", "ministre economie", "intelligence artificielle", "taux interet",
  "ce que", "que sait", "on sait", "selon procureur", "pres paris", "milliards euros", "millions euros", "milliards dollars",
]);

/** Content word pairs of a headline ("projet attentat", "affaire nvidia"), with a flag for name-like pairs. */
function pairs(title: string): { key: string; name: boolean }[] {
  const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const kept = words
    .map((w) => ({ t: normalizeTokens(w)[0], cap: /^\p{Lu}/u.test(w) }))
    .filter((x): x is { t: string; cap: boolean } => Boolean(x.t));
  const out: { key: string; name: boolean }[] = [];
  for (let i = 0; i + 1 < kept.length; i++) {
    const key = `${kept[i].t} ${kept[i + 1].t}`;
    if (!GENERIC_PAIRS.has(key)) out.push({ key, name: kept[i].cap && kept[i + 1].cap });
  }
  return out;
}

/**
 * A big story often splits into several groups (different angles, different words).
 * Groups whose headlines share a specific word pair ("projet d'attentat") are merged;
 * a shared name alone ("Laurent Nuñez") is not enough, it needs a second pair.
 */
function mergeRelated<G extends { tokens: Set<string>[]; articles: Article[] }>(groups: G[]): G[] {
  const parent = groups.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const index = new Map<string, number[]>();
  const keysOf = groups.map((g) => {
    const ps = g.articles.slice(0, 4).flatMap((a) => pairs(a.title));
    return new Map(ps.map((p) => [p.key, p.name]));
  });
  keysOf.forEach((m, i) => m.forEach((_, k) => index.set(k, [...(index.get(k) ?? []), i])));
  for (let i = 0; i < groups.length; i++) {
    const shared = new Map<number, { names: number; other: number }>();
    for (const [k, name] of keysOf[i]) {
      for (const j of index.get(k) ?? []) {
        if (j <= i) continue;
        const s = shared.get(j) ?? { names: 0, other: 0 };
        if (name) s.names++;
        else s.other++;
        shared.set(j, s);
      }
    }
    for (const [j, s] of shared) if (s.other >= 1 || s.names >= 2) parent[find(j)] = find(i);
  }
  const merged = new Map<number, G>();
  groups.forEach((g, i) => {
    const r = find(i);
    const into = merged.get(r);
    if (!into) merged.set(r, { ...g, articles: [...g.articles], tokens: [...g.tokens] });
    else {
      into.articles.push(...g.articles);
      into.tokens.push(...g.tokens);
    }
  });
  return [...merged.values()];
}
