import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { env } from "./env";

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

// ───────────────────────────── HOOKS ─────────────────────────────

/** The five editorial angles, always in this order. */
export const HOOK_ANGLES = ["Choc", "Curiosité", "Controverse", "Chiffre", "Urgence"] as const;
export type HookAngle = (typeof HOOK_ANGLES)[number];

const HookSchema = z.object({
  hooks: z
    .array(z.object({ angle: z.enum(HOOK_ANGLES), text: z.string().describe("l'accroche, à dire face caméra, 1 à 2 phrases, moins de 25 mots") }))
    .describe("exactement 5 accroches, une par angle, dans l'ordre Choc, Curiosité, Controverse, Chiffre, Urgence"),
});

export async function writeHooks(item: { title: string; summary: string; status: string; sources: { name: string }[] }, numbers: string[], avoid: string[]) {
  const { data } = await structured(HookSchema, {
    system: `Tu écris des accroches (hooks) pour les 3 premières secondes de vidéos TikTok / Instagram Reels / YouTube Shorts d'un créateur francophone qui parle d'actualité.
${RULES}
- Une accroche se dit face caméra : oral, phrases courtes, pas de jargon marketing.
- Un chiffre cité doit figurer dans le titre, le résumé ou les données fournies. Sinon, l'angle Chiffre met en avant un fait marquant sans chiffre.
- Si l'information n'est pas confirmée, l'accroche ne la présente pas comme certaine.`,
    user: `Écris 5 accroches sur CETTE actualité, une par angle, vraiment différentes (pas 5 reformulations) :
1. Choc : interpelle immédiatement, provoque.
2. Curiosité : mystère, donne envie de connaître la suite sans tout révéler.
3. Controverse : une formulation qui suscite le débat.
4. Chiffre : met en avant une donnée ou un fait marquant (uniquement des chiffres fournis).
5. Urgence : pourquoi il faut s'y intéresser maintenant.
${avoid.length ? `Ne répète pas : ${avoid.map((a) => `« ${a} »`).join(" ; ")}\n` : ""}
Titre : ${item.title}
Statut : ${item.status === "confirmé" ? `confirmé par ${item.sources.length} médias` : "une seule source pour l'instant"}
Résumé : ${item.summary}
Données chiffrées disponibles : ${numbers.join(" ; ") || "aucune"}
Sources : ${item.sources.map((s) => s.name).join(", ")}`,
    maxTokens: 4000,
    effort: "medium",
  });
  return HOOK_ANGLES.map((angle) => data.hooks.find((h) => h.angle === angle)).filter((h): h is { angle: HookAngle; text: string } => Boolean(h));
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
