const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", ecirc: "ê",
  agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô", ucirc: "û", ugrave: "ù", icirc: "î", iuml: "ï",
  euml: "ë", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", hellip: "…",
  ndash: "–", mdash: "—", euro: "€", oelig: "œ", Eacute: "É", Agrave: "À", Ccedil: "Ç",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, g: string) => {
    if (g[0] === "#") {
      const code = g[1].toLowerCase() === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED[g] ?? m;
  });
}

export function stripHtml(s: string): string {
  return decodeEntities(
    clean(s)
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/** Removes control characters (Postgres rejects \u0000). */
export function clean(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

export function truncate(s: string, n: number): string {
  s = clean(s);
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…";
}

const STOP = new Set(
  (
    "le la les un une des du de d l et ou en au aux a à pour par sur dans avec sans est sont été être " +
    "ce cet cette ces son sa ses leur leurs qui que quoi dont plus moins pas ne se s y il elle ils elles on nous vous " +
    "the a an of to in on for and or is are was were be by with at from as after over new says said will has have " +
    "it its his her their this that these those about into vs comment pourquoi quand après avant selon face fait " +
    "faire deux trois ans an jour jours direct live video vidéo info infos actu"
  ).split(" "),
);

export function normalizeTokens(title: string): string[] {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

const EN = new Set(["the", "of", "this", "is", "what", "and", "to", "by", "full", "english", "sub", "you", "my", "with", "for", "how", "song", "episode", "ep", "who", "your", "when", "in", "on"]);
const FR = new Set(["le", "la", "les", "de", "des", "du", "un", "une", "et", "est", "pour", "avec", "sur", "dans", "qui", "que", "pas", "au", "aux", "à", "en", "ce", "son", "sa", "ses"]);
/** Rough language guess on a title: the app is for a French-speaking audience. */
export function looksEnglish(title: string): boolean {
  const words = title.toLowerCase().split(/[^a-zà-ÿ']+/).filter(Boolean);
  let en = 0, fr = 0;
  for (const w of words) {
    if (EN.has(w)) en++;
    if (FR.has(w)) fr++;
  }
  return (en >= 2 && en > fr) || (en >= 1 && fr === 0 && !/[à-ÿ]/i.test(title));
}
