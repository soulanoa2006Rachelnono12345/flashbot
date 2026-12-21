import { CATEGORIES, CATEGORY_RULES, normalizeForMatch, OFF_TOPIC, type Category } from "../sources";

export type Scores = Record<Category, number>;

/** Keyword evidence per category for one text. */
export function categoryScores(text: string): Scores {
  const t = normalizeForMatch(text);
  const out = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Scores;
  for (const c of CATEGORIES) for (const [re, pts] of CATEGORY_RULES[c]) if (re.test(t)) out[c] += pts;
  return out;
}

export const isOffTopic = (text: string) => OFF_TOPIC.test(normalizeForMatch(text));

/**
 * Category of a story from all its articles: each article votes with its keyword
 * evidence, and a feed dedicated to a category adds weight to that category.
 * Returns null when nothing points to one of the four categories.
 */
export function classifyStory(articles: { title: string; summary: string; category?: string }[]): Category | null {
  const total = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Scores;
  for (const a of articles.slice(0, 12)) {
    const s = categoryScores(`${a.title} ${a.summary.slice(0, 200)}`);
    for (const c of CATEGORIES) total[c] += s[c];
    if (a.category && (CATEGORIES as readonly string[]).includes(a.category)) total[a.category as Category] += 2;
  }
  let best: Category | null = null;
  for (const c of CATEGORIES) if (total[c] > 0 && (!best || total[c] > total[best])) best = c;
  return best;
}
