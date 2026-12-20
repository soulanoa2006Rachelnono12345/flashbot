// Every data source lives here. Add a feed = add one line.
export type NewsSource = {
  id: string;
  name: string;
  url: string;
  lang: "fr" | "en";
  /** Google News aggregates: the real outlet comes from each item's <source>. */
  aggregator?: boolean;
  /** Weight in the "importance" score (reference outlets > aggregators). */
  weight?: number;
  category?: string;
};

const gn = (q: string, lang: "fr" | "en" = "fr") =>
  lang === "fr"
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=fr&gl=FR&ceid=FR:fr`
    : `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
const gnTopic = (topic: string) =>
  `https://news.google.com/rss/headlines/section/topic/${topic}?hl=fr&gl=FR&ceid=FR:fr`;

export const NEWS_SOURCES: NewsSource[] = [
  // Google News (FR) — wide coverage, good "how many outlets talk about it" signal
  { id: "gn-une", name: "Google News · À la une", url: "https://news.google.com/rss?hl=fr&gl=FR&ceid=FR:fr", lang: "fr", aggregator: true },
  { id: "gn-france", name: "Google News · France", url: gnTopic("NATION"), lang: "fr", aggregator: true, category: "politique" },
  { id: "gn-monde", name: "Google News · Monde", url: gnTopic("WORLD"), lang: "fr", aggregator: true, category: "international" },
  { id: "gn-eco", name: "Google News · Économie", url: gnTopic("BUSINESS"), lang: "fr", aggregator: true, category: "économie" },
  { id: "gn-tech", name: "Google News · Tech", url: gnTopic("TECHNOLOGY"), lang: "fr", aggregator: true, category: "tech & IA" },
  { id: "gn-faitsdivers", name: "Google News · Faits divers", url: gn("faits divers when:1d"), lang: "fr", aggregator: true, category: "société" },
  { id: "gn-politique", name: "Google News · Politique française", url: gn("gouvernement OR Assemblée nationale OR Élysée when:1d"), lang: "fr", aggregator: true, category: "politique" },
  { id: "gn-ecomonde", name: "Google News · Économie mondiale", url: gn("économie mondiale OR marchés OR Bourse when:1d"), lang: "fr", aggregator: true, category: "économie" },
  // Agencies (no free public RSS: reached through Google News)
  { id: "gn-reuters", name: "Reuters (via Google News)", url: gn("site:reuters.com when:1d", "en"), lang: "en", aggregator: true, weight: 1.5 },
  { id: "gn-afp", name: "AFP (via Google News)", url: gn("AFP when:1d"), lang: "fr", aggregator: true, weight: 1.3 },
  { id: "gn-cnn", name: "CNN (via Google News)", url: gn("site:cnn.com when:1d", "en"), lang: "en", aggregator: true },
  // French outlets
  { id: "franceinfo", name: "Franceinfo", url: "https://www.francetvinfo.fr/titres.rss", lang: "fr", weight: 1.4 },
  { id: "lemonde", name: "Le Monde", url: "https://www.lemonde.fr/rss/une.xml", lang: "fr", weight: 1.5 },
  { id: "lesechos", name: "Les Échos", url: "https://syndication.lesechos.fr/rss/rss_une.xml", lang: "fr", weight: 1.4, category: "économie" },
  { id: "bfmbusiness", name: "BFM Business", url: "https://www.bfmtv.com/rss/economie/", lang: "fr", weight: 1.2, category: "économie" },
  { id: "bfmtv", name: "BFMTV", url: "https://www.bfmtv.com/rss/news-24-7/", lang: "fr", weight: 1.1 },
  { id: "lefigaro", name: "Le Figaro", url: "https://www.lefigaro.fr/rss/figaro_actualites.xml", lang: "fr", weight: 1.3 },
  { id: "france24", name: "France 24", url: "https://www.france24.com/fr/rss", lang: "fr", weight: 1.2, category: "international" },
  { id: "20minutes", name: "20 Minutes", url: "https://www.20minutes.fr/feeds/rss-une.xml", lang: "fr", weight: 1.0 },
  { id: "numerama", name: "Numerama", url: "https://www.numerama.com/feed/", lang: "fr", weight: 1.0, category: "tech & IA" },
  // International outlets
  { id: "bbc-world", name: "BBC News", url: "https://feeds.bbci.co.uk/news/world/rss.xml", lang: "en", weight: 1.4, category: "international" },
  { id: "bbc-business", name: "BBC Business", url: "https://feeds.bbci.co.uk/news/business/rss.xml", lang: "en", weight: 1.2, category: "économie" },
  { id: "guardian", name: "The Guardian", url: "https://www.theguardian.com/world/rss", lang: "en", weight: 1.3, category: "international" },
  { id: "ft", name: "Financial Times", url: "https://www.ft.com/rss/home/international", lang: "en", weight: 1.4, category: "économie" },
  { id: "verge", name: "The Verge", url: "https://www.theverge.com/rss/index.xml", lang: "en", weight: 1.0, category: "tech & IA" },
];

export const CATEGORIES = [
  "économie",
  "politique",
  "international",
  "société",
  "tech & IA",
  "insolite",
  "polémique",
  "culture",
  "viral",
] as const;
export type Category = (typeof CATEGORIES)[number];

export type TrendSourceId = "google-trends" | "wikipedia" | "reddit-france" | "reddit-tiktok" | "reddit-funny" | "dailymotion" | "tiktok" | "news" | "youtube" | "web-search";

export const TREND_SOURCES: { id: TrendSourceId; name: string }[] = [
  { id: "tiktok", name: "TikTok · hashtags tendance FR" },
  { id: "news", name: "Actualités du jour" },
  { id: "google-trends", name: "Google Trends (France)" },
  { id: "wikipedia", name: "Wikipédia FR · pages les plus vues" },
  { id: "reddit-france", name: "Reddit r/france" },
  { id: "reddit-tiktok", name: "Reddit r/TikTokCringe" },
  { id: "reddit-funny", name: "Reddit r/funny" },
  { id: "dailymotion", name: "Dailymotion · humour FR" },
  { id: "youtube", name: "YouTube · humour FR" },
  { id: "web-search", name: "Recherche web (Claude)" },
];

/** Links shown in the TREND tab for manual checks (no public API exists for these). */
export const MANUAL_TREND_LINKS = [
  { name: "TikTok Creative Center · sons", url: "https://ads.tiktok.com/business/creativecenter/inspiration/popular/music/pc/fr" },
  { name: "TikTok Creative Center · hashtags", url: "https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/fr" },
  { name: "Google Trends · France", url: "https://trends.google.fr/trending?geo=FR" },
  { name: "Instagram · Reels tendance", url: "https://www.instagram.com/reels/" },
];

// ───────────── Editorial preferences ─────────────
// Matched on lowercase text without accents (see normalizeForMatch).

/** Topics never shown (news, trends, hooks). */
export const EXCLUDED_TOPICS =
  /\b(israel\w*|gaza\w*|palestin\w*|hamas|hezbollah|netanyah\w*|cisjordanie|west bank|tel[- ]aviv|jerusalem|tsahal|idf|knesset|eisenkot|lapid|gantz|sionis\w*|antisionis\w*)\b/;

/** Preferred topics get a ranking boost: world economy, French politics, faits divers. */
export const FOCUS_TOPICS: { label: string; re: RegExp }[] = [
  {
    label: "économie",
    re: /\b(econom\w*|bourse|marches?|inflation|croissance|recession|pib|bce|fed|banque centrale|taux|dollar|euro|wall street|cac ?40|petrole|commerce|douane\w*|tarifs?|entreprises?|emploi|chomage|faillite|dette|budget|impots?|salaires?|economy|markets?|stocks?|tariffs?|trade|inflation|oil)\b/,
  },
  {
    label: "politique française",
    re: /\b(gouvernement|assemblee|senat|ministre|elysee|matignon|macron|premier ministre|presidentielle|deputes?|senateurs?|lfi|rassemblement national|insoumis\w*|motion de censure|49[.,]3|municipales|legislatives|parti socialiste|republicains)\b/,
  },
  {
    label: "faits divers",
    re: /\b(faits? divers|police|gendarm\w*|enquete|interpell\w*|mis en examen|garde a vue|proces|tribunal|meurtre|homicide|agression|accident|incendie|disparition|disparu\w*|braquage|vol|cambriolage|condamne\w*|ecroue\w*|suspect)\b/,
  },
];

export function normalizeForMatch(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export const isExcluded = (text: string) => EXCLUDED_TOPICS.test(normalizeForMatch(text));
