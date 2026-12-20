import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { env } from "./env";
import { CATEGORIES } from "./sources";
import type { Cluster } from "./collect/cluster";
import type { Signal } from "./collect/signals";

export class AiUnavailableError extends Error {}

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  const key = env.anthropicKey();
  if (!key) throw new AiUnavailableError("ANTHROPIC_API_KEY non configurée");
  if (!client) client = new Anthropic({ apiKey: key, timeout: 240_000, maxRetries: 2 });
  return client;
}
export const aiConfigured = () => Boolean(env.anthropicKey());

// Server-side refusal fallback is only offered on some models.
const FALLBACK_MODELS = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5)/;

type CallOpts = {
  system: string;
  user: string;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  tools?: Anthropic.Beta.BetaToolUnion[];
};

/**
 * One structured Claude call. Returns the validated object plus every URL that
 * a server tool (web search / web fetch) actually returned, so callers can
 * reject links the model did not really see.
 */
async function structured<S extends z.ZodType>(schema: S, opts: CallOpts): Promise<{ data: z.infer<S>; seenUrls: Map<string, { title: string; age?: string }> }> {
  const c = anthropic();
  const model = env.anthropicModel();
  const useFallback = FALLBACK_MODELS.test(model);
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: opts.user }];
  const seenUrls = new Map<string, { title: string; age?: string }>();

  for (let turn = 0; turn < 4; turn++) {
    const res = await c.beta.messages.parse({
      model,
      max_tokens: opts.maxTokens ?? 16000,
      system: opts.system,
      messages,
      output_config: { effort: opts.effort ?? "medium", format: betaZodOutputFormat(schema) },
      ...(opts.tools ? { tools: opts.tools } : {}),
      ...(useFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
    });

    for (const block of res.content) {
      if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        for (const r of block.content) if (r.type === "web_search_result") seenUrls.set(r.url, { title: r.title, age: r.page_age ?? undefined });
      }
      if (block.type === "web_fetch_tool_result" && block.content.type === "web_fetch_result") {
        seenUrls.set(block.content.url, { title: block.content.content.title ?? block.content.url });
      }
    }

    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] });
      continue;
    }
    if (res.stop_reason === "refusal") throw new Error("Le modèle a refusé de traiter cette demande");
    if (res.stop_reason === "max_tokens") throw new Error("Réponse IA tronquée (max_tokens)");
    const parsed = res.parsed_output as z.infer<S> | null;
    if (!parsed) throw new Error("Réponse IA illisible");
    return { data: parsed, seenUrls };
  }
  throw new Error("La recherche IA n'a pas abouti");
}

const RULES = `Règles absolues :
- N'utilise QUE les informations fournies (ou trouvées via tes outils). N'invente jamais un fait, un chiffre, une citation, une date ou une source.
- Distingue toujours : FAITS (rapportés par les sources), DÉCLARATIONS (attribuées à quelqu'un, avec qui l'a dit) et ANALYSE (ton interprétation, présentée comme telle).
- Une information rapportée par un seul média, ou formulée au conditionnel, n'est jamais présentée comme confirmée.
- Pas de sensationnalisme trompeur. Ton naturel, français courant, adapté à une vidéo courte face caméra.`;

// ───────────────────────────── NEWS ─────────────────────────────

const NewsItemSchema = z.object({
  cluster_ids: z.array(z.number().int()).describe("ids des groupes d'articles fournis qui traitent de CE sujet (fusionne les doublons, y compris FR/EN)"),
  title: z.string().describe("titre accrocheur mais exact, en français, 90 caractères max"),
  category: z.enum(CATEGORIES),
  summary: z.string().describe("résumé en 2-3 phrases, en français"),
  facts: z.array(z.string()).describe("2 à 4 faits essentiels rapportés par les sources"),
  claims: z.array(z.object({ who: z.string(), what: z.string() })).describe("déclarations attribuées (vide si aucune)"),
  analysis: z.string().describe("contexte / analyse, clairement de l'interprétation"),
  status: z.enum(["confirmé", "en développement", "non confirmé"]),
  why_video: z.string().describe("pourquoi ce sujet mérite une vidéo, 1-2 phrases"),
  angle: z.string().describe("angle éditorial proposé, 1-2 phrases"),
  virality: z.enum(["faible", "moyen", "élevé"]),
  virality_reason: z.string().describe("justification courte de l'estimation"),
  priority: z.boolean().describe("true si le sujet mérite d'être traité aujourd'hui en priorité"),
});
const NewsSchema = z.object({ items: z.array(NewsItemSchema) });
export type AiNewsItem = z.infer<typeof NewsItemSchema>;

export async function selectNews(clusters: Cluster[], today: string): Promise<AiNewsItem[]> {
  const input = clusters.map((c) => ({
    id: c.id,
    nb_medias: c.outlets.length,
    medias: c.outlets.slice(0, 8),
    plus_recent: c.newest,
    titres: [...new Set(c.articles.map((a) => a.title))].slice(0, 4),
    extraits: c.articles.map((a) => a.summary).filter(Boolean).slice(0, 2),
  }));
  const { data } = await structured(NewsSchema, {
    system: `Tu es le rédacteur en chef de FLASHBOT, l'assistant de veille d'un créateur de contenu francophone (TikTok / Instagram) qui traite : économie & finance, politique française et internationale, insolite, polémiques et dramas médiatiques, sujets de société, tech & IA, phénomènes viraux.
${RULES}`,
    user: `Nous sommes le ${today}. Voici les groupes d'articles collectés ces dernières 36 heures (déjà pré-triés, chaque groupe = un même événement selon un regroupement automatique imparfait).

Sélectionne les 10 sujets les plus intéressants POUR UNE VIDÉO COURTE, pas simplement les plus récents. Critères : importance, impact économique ou social, nombre de médias qui en parlent, caractère surprenant, potentiel de débat, pertinence pour le public français, intérêt international. Varie les catégories. Fusionne les groupes qui parlent du même événement (indique tous leurs ids). Écarte les sujets purement locaux, sportifs de routine, nécrologies sans enjeu, ou les contenus promotionnels.

Classe-les du plus au moins prioritaire.

GROUPES :
${JSON.stringify(input)}`,
    maxTokens: 20000,
    effort: "medium",
  });
  return data.items.filter((i) => i.cluster_ids.some((id) => clusters.some((c) => c.id === id))).slice(0, 10);
}

// ───────────────────────────── TRENDS ─────────────────────────────

const TrendSchema = z.object({
  trends: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      platform: z.enum(["TikTok", "Instagram", "TikTok & Instagram", "YouTube Shorts", "X", "Multi-plateformes"]),
      why_now: z.string().describe("pourquoi ça marche en ce moment"),
      format_example: z.string().describe("exemple concret de format à reproduire"),
      adaptation: z.string().describe("comment l'adapter à un contenu actu / éco / société"),
      example_url: z.string().describe("URL d'un exemple public parmi les URLs vues (signaux ou recherche), sinon chaîne vide"),
      evidence: z.array(z.string()).describe("références des signaux (ex: S3) et/ou URLs de recherche qui prouvent la tendance"),
      freshness: z.enum(["vérifiée", "probable", "non vérifiable"]).describe("vérifiée = source datée de moins de 7 jours"),
      evolution: z.string().describe("évolution si une donnée fiable existe (ex: trafic Google Trends), sinon chaîne vide"),
    }),
  ),
});
export type AiTrend = z.infer<typeof TrendSchema>["trends"][number];

export async function detectTrends(signals: (Signal & { ref: string })[], today: string, useWebSearch: boolean) {
  const tools: Anthropic.Beta.BetaToolUnion[] | undefined = useWebSearch
    ? [{ type: "web_search_20260318", name: "web_search", max_uses: 5, user_location: { type: "approximate", country: "FR", timezone: "Europe/Paris" } }]
    : undefined;
  const { data, seenUrls } = await structured(TrendSchema, {
    system: `Tu es l'analyste tendances de FLASHBOT pour un créateur francophone qui publie sur TikTok et Instagram (actu, économie, société, tech, polémiques).
${RULES}
- Tu n'as PAS accès aux statistiques internes de TikTok ou d'Instagram : ne prétends jamais en avoir. Ne cite pas un chiffre de vues TikTok sauf s'il apparaît dans une source.
- Ne présente jamais une tendance ancienne comme nouvelle. Si tu ne peux pas dater une tendance, marque-la "non vérifiable".`,
    user: `Nous sommes le ${today}. Identifie les 5 tendances les plus intéressantes du moment pour ce créateur : sons viraux, formats de vidéo, challenges, mèmes, expressions, concepts humoristiques, débats qui font réagir, tendances culturelles, techniques de montage ou de narration.

Signaux collectés automatiquement (chacun a une référence) :
${signals.map((s) => `${s.ref} [${s.source}] ${s.label}${s.metric ? ` — ${s.metric}` : ""}${s.detail ? ` — ${s.detail}` : ""}${s.at ? ` (${s.at.slice(0, 10)})` : ""}`).join("\n")}

${useWebSearch ? `Utilise la recherche web (requêtes en français et en anglais, ex. "tendance TikTok" + mois en cours, "trend TikTok France", "son viral TikTok", "Instagram Reels trend") pour trouver des articles RÉCENTS (moins de 7 jours idéalement) qui décrivent des tendances TikTok/Instagram actuelles. Privilégie ces sources pour les tendances propres aux réseaux sociaux, et les signaux ci-dessus pour les sujets qui font parler.` : "La recherche web est désactivée : appuie-toi sur les signaux. Les tendances de format propres à TikTok seront souvent \"non vérifiable\"."}

Chaque tendance doit citer ses preuves dans "evidence". "example_url" doit être une URL réellement vue (signal ou résultat de recherche), sinon vide.`,
    maxTokens: 16000,
    effort: "medium",
    tools,
  });
  return { trends: data.trends.slice(0, 5), seenUrls };
}

// ───────────────────────────── HOOKS ─────────────────────────────

export const HOOK_TECHNIQUES = [
  "curiosité",
  "surprise",
  "contradiction",
  "question",
  "chiffre",
  "situation inattendue",
  "suspense",
  "mise en situation",
  "opposition",
] as const;

const HookSchema = z.object({
  hooks: z.array(
    z.object({
      text: z.string().describe("l'accroche, à dire face caméra, 1 à 2 phrases, moins de 25 mots"),
      technique: z.enum(HOOK_TECHNIQUES),
      news_index: z.number().int().describe("index du sujet utilisé dans la liste fournie"),
    }),
  ),
});
export type AiHook = z.infer<typeof HookSchema>["hooks"][number];

export const TONES = ["pertinence", "choc", "humour"] as const;
const TONE_GUIDE: Record<string, string> = {
  pertinence: "clair et utile : pourquoi ce sujet compte pour la personne qui regarde",
  choc: "percutant, effet de surprise, sans exagérer les faits ni être macabre",
  humour: "léger et drôle, jamais sur un drame, des morts ou des victimes (choisis alors un autre sujet)",
};

export async function writeHooks(topics: { title: string; summary: string; facts: string[]; status: string }[], tone: string, avoid: string[]) {
  const { data } = await structured(HookSchema, {
    system: `Tu écris des accroches (hooks) pour les 3 premières secondes de vidéos TikTok / Instagram d'un créateur francophone qui parle d'actualité.
${RULES}
- Une accroche doit pouvoir être prononcée naturellement face caméra : oral, phrases courtes, pas de jargon marketing, pas de "Incroyable !!!", pas de promesse que la vidéo ne tiendra pas.
- Un chiffre cité doit venir des faits fournis. Si le sujet n'est pas confirmé, l'accroche ne doit pas le présenter comme certain.`,
    user: `Écris 5 accroches, chacune sur un sujet différent si possible, avec 5 techniques différentes parmi : ${HOOK_TECHNIQUES.join(", ")}.
Ton demandé : ${tone} (${TONE_GUIDE[tone] ?? tone}).
${avoid.length ? `Évite de répéter ces accroches déjà proposées :\n${avoid.map((a) => `- ${a}`).join("\n")}\n` : ""}
Sujets du jour :
${topics.map((t, i) => `[${i}] ${t.title} (${t.status}) — ${t.summary} Faits : ${t.facts.join(" ; ")}`).join("\n")}`,
    maxTokens: 8000,
    effort: "medium",
  });
  return data.hooks.slice(0, 5);
}

// ───────────────────────────── VIDEO PREP ─────────────────────────────

const PrepSchema = z.object({
  angle: z.string().describe("un angle original pour traiter l'info"),
  summary: z.string().describe("résumé compréhensible par tous, 3-4 phrases"),
  key_points: z.array(z.string()).describe("exactement 3 arguments ou informations à développer"),
  question: z.string().describe("question à poser aux spectateurs pour lancer les commentaires"),
  conclusion: z.string().describe("proposition de conclusion"),
  hook: z.string().describe("accroche d'ouverture"),
  script: z.string().describe("script complet de 45 à 60 secondes à lire face caméra, paragraphes courts séparés par des sauts de ligne"),
  to_verify: z.array(z.string()).describe("points à vérifier ou précautions avant de publier (vide si aucun)"),
});
export type VideoPrep = z.infer<typeof PrepSchema>;

export async function prepareVideo(item: {
  title: string;
  summary: string;
  facts: string[];
  claims: { who: string; what: string }[];
  analysis: string | null;
  status: string;
  angle: string | null;
  sources: { name: string; url: string }[];
}): Promise<VideoPrep> {
  const domains = [...new Set(item.sources.map((s) => { try { return new URL(s.url).hostname; } catch { return ""; } }).filter((h) => h && !h.endsWith("news.google.com")))];
  const tools: Anthropic.Beta.BetaToolUnion[] | undefined = domains.length
    ? [{ type: "web_fetch_20260318", name: "web_fetch", max_uses: 2, allowed_domains: domains.slice(0, 10) }]
    : undefined;
  const { data } = await structured(PrepSchema, {
    system: `Tu aides un créateur francophone à transformer une actualité en vidéo courte (TikTok / Instagram).
${RULES}`,
    user: `Sujet : ${item.title}
Statut : ${item.status}
Résumé : ${item.summary}
Faits : ${item.facts.join(" ; ")}
Déclarations : ${item.claims.map((c) => `${c.who} : « ${c.what} »`).join(" ; ") || "aucune"}
Analyse : ${item.analysis ?? ""}
Angle suggéré : ${item.angle ?? ""}
Sources :
${item.sources.map((s) => `- ${s.name} : ${s.url}`).join("\n")}

${tools ? "Tu peux lire jusqu'à 2 articles sources avec web_fetch pour préciser les faits." : ""}
Prépare la vidéo. Dans le script, attribue clairement les déclarations ("selon…", "d'après…") et signale ce qui n'est pas confirmé.`,
    maxTokens: 12000,
    effort: "medium",
    tools,
  });
  return { ...data, key_points: data.key_points.slice(0, 3) };
}
