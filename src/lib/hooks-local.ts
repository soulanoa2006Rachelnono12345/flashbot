// Free hook generator: no AI, no API key. Five editorial angles built from the
// chosen article. It never adds facts: the only information in a hook comes from
// the headline, the summary, the number of outlets and the market data stored
// with the story. Single-source stories are attributed ("selon …").
import { normalizeForMatch } from "./sources";

export type HookQuote = { symbol: string; name: string; changePct: number; price: number; currency: string; at: string };
export type HookItem = {
  id: string; title: string; summary: string; status: string; category: string;
  sources: { name: string; url?: string }[]; latest_at: string | null; quotes: HookQuote[];
};
export type AngleHook = { angle: string; text: string };

const GRAVE = /\b(mort\w*|deces|decede\w*|tue\w*|victimes?|attentat\w*|terror\w*|meurtre\w*|homicide|viol\w*|bless\w*|enfants?|suicide|drame|assassin\w*|massacre|otages?|disparu\w*|naufrage\w*|agress\w*|incendie\w*|accident\w*|seisme)\b/;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Turns a headline into a clause that reads well inside a spoken sentence. */
export function subjectOf(title: string): string {
  let s = title
    .replace(/^\s*(EN DIRECT|DIRECT|VIDÉO|VIDEO|INFO [A-ZÉ0-9 ]+|INFOGRAPHIE|REPLAY|PODCAST)\s*[,:\-–—]\s*/i, "")
    .replace(/\s+[-–—|]\s+[^-–—|]{2,40}$/, "") // trailing " - Outlet"
    .replace(/[«»“”"]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!…]+$/, "");
  // Keep the first letter capital only for proper nouns / acronyms.
  const first = s.split(" ")[0] ?? "";
  if (first.length > 1 && first === cap(first.toLowerCase()) && !/^[A-Z]{2,}/.test(first) && COMMON_START.has(normalizeForMatch(first))) {
    s = s.charAt(0).toLowerCase() + s.slice(1);
  }
  s = s.split(/\s+;\s+/)[0]; // keep the main clause
  // Keep who said it: a reported claim must never read as a fact.
  let who = "";
  const attr = s.match(/,\s*(?:selon|annonce|affirme|assure|estime|declare|déclare|indique|explique)\s+([^,]{2,50})$/i);
  if (attr) {
    who = `, selon ${attr[1].trim()}`;
    s = s.slice(0, attr.index).trim();
  }
  if (s.length > 110) {
    const cut = s.slice(0, 110);
    const comma = cut.lastIndexOf(", ");
    s = comma > 50 ? cut.slice(0, comma) : cut.replace(/\s+\S*$/, "").replace(/(\s+(de|et|ou|la|le|les|des|du|à|en|un|une|pour|sur|par|avec))+$/i, "") + "…";
  }
  return s + who;
}

const COMMON_START = new Set([
  "deux", "trois", "un", "une", "le", "la", "les", "des", "du", "plus", "pres", "apres", "avant", "selon", "pour", "face", "en", "au", "aux",
  "ce", "cette", "ces", "nouveau", "nouvelle", "quand", "comment", "pourquoi", "rideaux", "ventes", "fin", "hausse", "baisse", "grève", "greve",
]);

function attributed(n: HookItem, s: string): string {
  if (n.status !== "confirmé" && n.sources[0]?.name && !/selon /.test(s)) return `${s} (selon ${n.sources[0].name})`;
  return s;
}

const NOT_ENTITY = new Set(["le", "la", "les", "un", "une", "des", "deux", "trois", "en", "au", "aux", "ce", "cette", "pour", "apres", "avant", "selon", "face", "plus", "pres", "quand", "comment", "pourquoi", "direct", "video", "info", "il", "elle", "ils", "on", "nouveau", "nouvelle"]);
const FALLBACK_ENTITY: Record<string, string> = {
  "faits-divers": "cette affaire", finances: "les marchés", "politique-fr": "la politique française", international: "la scène internationale",
};

/** The main name in a headline (person, company, country, institution), or a neutral fallback. */
export function keyEntity(title: string, category: string): string {
  const words = title.replace(/[«»“”"()]/g, " ").split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const w = words[i].replace(/[,:;.!?]+$/, "");
    if (!/^[A-ZÉÈÀÂÎÔ][\wÀ-ÿ'’-]+$/.test(w) || NOT_ENTITY.has(normalizeForMatch(w))) continue;
    if (i === 0 && COMMON_START.has(normalizeForMatch(w))) continue;
    const group = [w];
    for (let j = i + 1; j < words.length && group.length < 3; j++) {
      const nx = words[j].replace(/[,:;.!?]+$/, "");
      if (/^[A-ZÉÈÀÂÎÔ][\wÀ-ÿ'’-]+$/.test(nx)) group.push(nx);
      else break;
      if (words[j] !== nx) break; // punctuation ends the name
    }
    return group.join(" ");
  }
  return FALLBACK_ENTITY[category] ?? "cette affaire";
}

const NUMBER = /(\d[\d\s.,]*\s?(?:%|pour ?cent|milliards?|millions?|milliers|euros?|dollars?|€|\$|personnes|morts|victimes|blessés|ans|points?|km|tonnes|salariés|emplois|postes|habitants))/i;

/** Figures quoted by the article itself (title first), plus the linked market moves. */
export function extractNumbers(n: HookItem): string[] {
  const out: string[] = [];
  for (const t of [n.title, n.summary]) {
    const m = t.match(NUMBER);
    if (m) out.push(m[1].trim());
  }
  for (const q of n.quotes ?? []) out.push(`${q.name} ${fmtPct(q.changePct)}`);
  return out;
}

const fmtPct = (p: number) => `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;

/** Five hooks: Choc, Curiosité, Controverse, Chiffre, Urgence. Always five, always about this article. */
export function writeAngleHooks(n: HookItem, avoid: string[] = []): AngleHook[] {
  const s = attributed(n, subjectOf(n.title));
  const S = cap(s);
  const e = keyEntity(n.title, n.category);
  const grave = GRAVE.test(normalizeForMatch(n.title));
  const age = n.latest_at ? (Date.now() - new Date(n.latest_at).getTime()) / 3.6e6 : 24;
  const outlets = n.sources.length;
  const titleNumber = n.title.match(NUMBER)?.[1]?.trim();
  const quote = (n.quotes ?? []).slice().sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))[0];

  const choc = grave
    ? [`Arrêtez de scroller deux secondes : ${s}.`, `Ce qui s'est passé est grave : ${s}.`, `${S}. Il faut qu'on en parle.`]
    : [`Arrêtez de scroller : ${s}.`, `${S}. Oui, vous avez bien lu.`, `Personne ne l'avait vu venir : ${s}.`];

  const curiosite = [
    `Vous avez vu ce qui se passe avec ${e} ? Restez, je vous explique en 30 secondes.`,
    outlets >= 3 ? `Tout le monde parle de ${e} aujourd'hui. Voici ce qu'il faut vraiment comprendre.` : `Il se passe quelque chose avec ${e}, et presque personne ne l'explique vraiment.`,
    age <= 6 ? `Une info sur ${e} vient de tomber. Et la suite mérite votre attention.` : `Il y a un détail sur ${e} que la plupart des gens ont raté.`,
  ];

  const controverse: Record<string, string[]> = {
    "politique-fr": [`${S}. Courage politique ou grosse erreur ? Dites-moi en commentaire.`, `${S}. Pour vous, c'est une bonne idée ?`],
    finances: [`${S}. Bonne nouvelle ou signal d'alarme ? Je vous donne les deux lectures.`, `${S}. Est-ce qu'il faut s'en inquiéter ? Le débat est ouvert.`],
    international: [`${S}. Faut-il s'en inquiéter ? Le débat est ouvert.`, `${S}. Et vous, vous en pensez quoi ?`],
    "faits-divers": [`${S}. Une question se pose : comment en est-on arrivé là ?`, `${S}. Est-ce qu'on aurait pu l'éviter ?`],
  };

  const chiffre: string[] = [];
  if (quote) {
    const when = ["BTC", "ETH", "SOL", "XRP", "BNB", "DOGE"].includes(quote.symbol) ? " en 24 h" : " sur la dernière séance";
    chiffre.push(`${quote.name} : ${fmtPct(quote.changePct)}${when}. Derrière ce chiffre, il y a cette info : ${s}.`);
  }
  if (titleNumber) chiffre.push(`${cap(titleNumber)} : c'est le chiffre à retenir. ${S}.`);
  if (!chiffre.length) {
    chiffre.push(outlets >= 3 ? `${outlets} médias en parlent aujourd'hui : ${s}.` : `Le fait marquant à retenir aujourd'hui : ${s}.`);
  }

  const urgence =
    age <= 3
      ? [`Ça vient de tomber : ${s}. Voilà pourquoi ça compte.`]
      : n.category === "finances"
        ? [`Si vous avez de l'épargne ou des placements, ne passez pas à côté : ${s}.`]
        : n.category === "politique-fr"
          ? [`Ce qui se joue en ce moment peut toucher votre quotidien : ${s}.`]
          : n.category === "international"
            ? [`Ce qui se passe là-bas peut avoir des conséquences jusqu'ici : ${s}.`]
            : [`À connaître aujourd'hui : ${s}.`];

  const avoidSet = new Set(avoid);
  const choose = (xs: string[]) => {
    const fresh = xs.filter((x) => !avoidSet.has(x));
    return pick(fresh.length ? fresh : xs).replace(/…\./g, "…").replace(/…\)\./g, "…).").replace(/\.\./g, ".");
  };
  return [
    { angle: "Choc", text: choose(choc) },
    { angle: "Curiosité", text: choose(curiosite) },
    { angle: "Controverse", text: choose(controverse[n.category] ?? controverse.international) },
    { angle: "Chiffre", text: choose(chiffre) },
    { angle: "Urgence", text: choose(urgence) },
  ];
}
