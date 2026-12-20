// Free hook generator: no AI, no API key. Builds spoken hooks from the day's real
// news titles with hand-written templates per tone. Never adds facts: the only
// information in a hook is the outlet's own headline (attributed when single-source).
import { normalizeForMatch } from "./sources";
import { looksEnglish } from "./collect/text";

export const LOCAL_TONES = ["pertinence", "choc", "humour"] as const;
export type LocalTone = (typeof LOCAL_TONES)[number];

export type HookNews = { id: string; title: string; status: string; category: string; sources: { name: string }[] };
export type LocalHook = { text: string; technique: string; news: HookNews };

/** `serious`: fits any news, including deaths and tragedies. */
type Template = { technique: string; make: (s: string) => string; serious?: boolean };

const TEMPLATES: Record<LocalTone, Template[]> = {
  pertinence: [
    { technique: "curiosité", make: (s) => `Si vous ne deviez retenir qu'une info aujourd'hui, c'est celle-là : ${s}.`, serious: true },
    { technique: "mise en situation", make: (s) => `Ça va vous concerner plus que vous ne le pensez : ${s}.` },
    { technique: "question", make: (s) => `Vous avez vu passer ça ? ${cap(s)}. Je vous explique en 30 secondes.`, serious: true },
    { technique: "suspense", make: (s) => `Tout le monde en parle ce matin, et voilà pourquoi : ${s}.`, serious: true },
    { technique: "curiosité", make: (s) => `L'info du jour que personne ne vous explique vraiment : ${s}.`, serious: true },
    { technique: "opposition", make: (s) => `On vous en parle partout, mais on oublie l'essentiel : ${s}.` },
    { technique: "question", make: (s) => `Qu'est-ce que ça change pour vous ? ${cap(s)}.` },
  ],
  choc: [
    { technique: "surprise", make: (s) => `Personne ne l'avait vu venir : ${s}.`, serious: true },
    { technique: "situation inattendue", make: (s) => `Vous allez avoir du mal à y croire, et pourtant : ${s}.` },
    { technique: "surprise", make: (s) => `Arrêtez tout deux secondes : ${s}.` },
    { technique: "contradiction", make: (s) => `On pensait que ça n'arriverait jamais. Et pourtant : ${s}.` },
    { technique: "suspense", make: (s) => `Ce qui vient de se passer est énorme : ${s}.`, serious: true },
    { technique: "situation inattendue", make: (s) => `Lisez bien ce titre : ${s}. Oui, c'est réel.`, serious: true },
  ],
  humour: [
    { technique: "situation inattendue", make: (s) => `Moi qui pensais passer une journée tranquille… ${cap(s)}.` },
    { technique: "contradiction", make: (s) => `Non, ce n'est pas une blague : ${s}.` },
    { technique: "mise en situation", make: (s) => `Je vous résume l'actu comme au comptoir : ${s}.` },
    { technique: "surprise", make: (s) => `Pendant que vous dormiez : ${s}. Rien que ça.` },
    { technique: "suspense", make: (s) => `Petit point actu, attachez vos ceintures : ${s}.` },
    { technique: "opposition", make: (s) => `Le monde continue de tourner, mais pas toujours rond : ${s}.` },
  ],
};

// Humour is never applied to tragedies.
const GRAVE = /\b(mort\w*|deces|decede\w*|tue\w*|victimes?|attentat\w*|terror\w*|meurtre\w*|homicide|viol\w*|guerre|bless\w*|enfants?|suicide|drame|tragique|assassin\w*|massacre|otages?|disparu\w*|cancer|catastrophe|seisme|incendie\w*|traite|migrants?|naufrage\w*|attaque\w*|agress\w*|ecroue\w*|prison|deport\w*|famine|maladie)\b/;
// Live blogs and service pages make poor hooks ("suivez la finale…").
const NOT_A_STORY = /\b(en direct|direct|suivez|live|replay|podcast|horoscope|meteo|programme tv|jeu concours)\b/;
// Shock tone avoids sounding gleeful about deaths.
const DEATH = /\b(mort\w*|deces|decede\w*|tue\w*|suicide|assassin\w*)\b/;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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

function attributed(n: HookNews, s: string): string {
  // Single-source story: say who reports it, never present it as established.
  if (n.status !== "confirmé" && n.sources[0]?.name) return `${s} (selon ${n.sources[0].name})`;
  return s;
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Five hooks on five different news items with five different templates. */
export function writeLocalHooks(news: HookNews[], tone: LocalTone, avoid: string[] = []): LocalHook[] {
  const avoidSet = new Set(avoid);
  const eligible = news.filter((n) => {
    const t = normalizeForMatch(n.title);
    if (NOT_A_STORY.test(t) || looksEnglish(n.title)) return false;
    if (tone === "humour") return !GRAVE.test(t);
    if (tone === "choc") return !DEATH.test(t);
    return true;
  });
  // Favour the top of the ranking while varying from one batch to the next.
  const pool = [...shuffle(eligible.slice(0, 6)), ...shuffle(eligible.slice(6))];
  const templates = shuffle(TEMPLATES[tone]);
  const out: LocalHook[] = [];
  for (const n of pool) {
    if (out.length >= 5) break;
    const subject = attributed(n, subjectOf(n.title));
    const grave = GRAVE.test(normalizeForMatch(n.title));
    for (let k = 0; k < templates.length; k++) {
      const tpl = templates[(out.length + k) % templates.length];
      if (grave && !tpl.serious) continue;
      const text = tpl.make(subject).replace(/…\./g, "…").replace(/…\)\./g, "…)");
      if (avoidSet.has(text) || out.some((h) => h.text.split(":")[0] === text.split(":")[0])) continue;
      out.push({ text, technique: tpl.technique, news: n });
      break;
    }
  }
  return out;
}

/** Up to five hooks about one chosen news item, each with a different template. */
export function writeLocalHooksFor(n: HookNews, tone: LocalTone, avoid: string[] = []): LocalHook[] {
  const t = normalizeForMatch(n.title);
  const grave = GRAVE.test(t);
  if (tone === "humour" && grave) throw new Error("Ce sujet est trop grave pour l'humour : choisissez Pertinence ou Choc.");
  const subject = attributed(n, subjectOf(n.title));
  const avoidSet = new Set(avoid);
  const out: LocalHook[] = [];
  for (const tpl of shuffle(TEMPLATES[tone])) {
    if (out.length >= 5) break;
    if (grave && !tpl.serious) continue;
    if (tone === "choc" && DEATH.test(t) && !tpl.serious) continue;
    const text = tpl.make(subject).replace(/…\./g, "…").replace(/…\)\./g, "…)");
    if (!avoidSet.has(text)) out.push({ text, technique: tpl.technique, news: n });
  }
  return out;
}
