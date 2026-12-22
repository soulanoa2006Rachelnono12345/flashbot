/**
 * Turns the user's plain-French editing instructions ("coupe le rush 2 de 0:03 à 0:10,
 * accroche : « … », fondu, musique douce…") into a precise editing plan.
 * Rule-based and free: every rule that matched is listed back to the user, and any
 * sentence nothing understood is reported, so the result is never a surprise.
 * Pure module (no DOM): used by the CRÉATION tab and testable on its own.
 */

export type Rush = { id: string; name: string; kind: "video" | "audio"; duration: number };

export type ClipPlan = { rushId: string; label: string; start: number; end: number; speed: number };

export type Filter = "none" | "bw" | "vintage" | "vivid" | "warm" | "cool";

export type EditPlan = {
  width: number;
  height: number;
  formatLabel: string;
  clips: ClipPlan[];
  music: { rushId: string; name: string; volume: number } | null;
  originalVolume: number;
  hook: { text: string; duration: number } | null;
  captions: string[];
  endText: string | null;
  filter: Filter;
  transition: boolean;
  zoom: boolean;
  progressBar: boolean;
  /** Output length in seconds (after speed changes). */
  total: number;
  understood: string[];
  notUnderstood: string[];
  warnings: string[];
};

export const MAX_TOTAL = 180;
const DYNAMIC_CUT = 3;

/** Lowercase, no accents, straight quotes — for matching only. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ");
}

const TIME = String.raw`(\d{1,2}:\d{2}(?:[.,]\d+)?|\d{1,3}(?:[.,]\d+)?\s*(?:s\b|sec\b|secondes?\b|min\b|minutes?\b)?)`;

/** "1:05" → 65, "12s" → 12, "1,5 s" → 1.5, "2 min" → 120. */
export function parseTime(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  const mmss = t.match(/^(\d{1,2}):(\d{2}(?:\.\d+)?)$/);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  const n = t.match(/^(\d{1,3}(?:\.\d+)?)\s*(min|minutes?)?/);
  if (!n) return null;
  return Number(n[1]) * (n[2] ? 60 : 1);
}

/** 65 → "1:05", 3.5 → "0:03.5". */
export const fmtTime = (s: number) => {
  const r = Math.round(s * 10) / 10;
  const m = Math.floor(r / 60);
  const sec = Math.round((r - m * 60) * 10) / 10;
  return `${m}:${sec % 1 ? sec.toFixed(1).padStart(4, "0") : String(sec).padStart(2, "0")}`;
};

const unquote = (s: string) => s.trim().replace(/^[«"“'\s]+|[»"”'\s]+$/g, "").trim();

/** Split into sentences, keeping times like "0:05" or "1.5" whole. */
function segments(text: string): string[] {
  return text
    .split(/\n|(?<=[!?;])\s+|(?<=[a-zàâçéèêëîïôûùüÿñæœ»"”)])\.\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

type Ctx = {
  videos: Rush[];
  ranges: Map<number, { start?: number; end?: number }>;
  trimStart: Map<number, number>;
  trimEnd: Map<number, number>;
  keepLast: Map<number, number>;
  keepFirst: Map<number, number>;
  speeds: Map<number, number>;
  removed: Set<number>;
  order: number[] | null;
  first: number | null;
  last: number | null;
  reverse: boolean;
  globalSpeed: number;
  target: number | null;
  dynamic: boolean;
  hookDuration: number;
};

export function buildPlan(instructions: string, rushes: Rush[]): EditPlan {
  const videos = rushes.filter((r) => r.kind === "video");
  const audios = rushes.filter((r) => r.kind === "audio");
  const plan: EditPlan = {
    width: 1080,
    height: 1920,
    formatLabel: "Vertical 9:16 (TikTok, Reels, Shorts)",
    clips: [],
    music: null,
    originalVolume: 1,
    hook: null,
    captions: [],
    endText: null,
    filter: "none",
    transition: false,
    zoom: false,
    progressBar: false,
    total: 0,
    understood: [],
    notUnderstood: [],
    warnings: [],
  };
  const c: Ctx = {
    videos,
    ranges: new Map(),
    trimStart: new Map(),
    trimEnd: new Map(),
    keepLast: new Map(),
    keepFirst: new Map(),
    speeds: new Map(),
    removed: new Set(),
    order: null,
    first: null,
    last: null,
    reverse: false,
    globalSpeed: 1,
    target: null,
    dynamic: false,
    hookDuration: 3,
  };
  let musicVolume: number | null = null;
  let noMusic = false;
  let wantsSubscribe = false;
  let wantsCaptions = false;
  /** Rush numbers mentioned, 1-based; "all" when none is named. */
  const targets = (n?: string) => (n ? [Number(n)] : videos.map((_, i) => i + 1));

  for (const seg of segments(instructions)) {
    const n = norm(seg);
    let hit = false;

    // — Text commands: their content is free text, so the segment is consumed. —
    const hook = seg.match(/^\s*(?:accroche|hook|titre|intro)\s*(?:\(([^)]*)\))?\s*[:=]\s*(.+)$/i) ?? seg.match(/(?:accroche|hook|titre)\s*:?\s*[«"“]([^»"”]+)[»"”]/i);
    if (hook) {
      const text = unquote(hook[2] ?? hook[1]);
      if (text) plan.hook = { text, duration: 3 };
      continue;
    }
    const caps = seg.match(/^\s*(?:sous[- ]?titres?|textes?|captions?)\s*[:=]\s*(.+)$/i);
    if (caps) {
      plan.captions = caps[1].split(/\s*(?:\/|\||;)\s*/).map(unquote).filter(Boolean);
      continue;
    }
    const end = seg.match(/^\s*(?:texte de fin|fin|outro|conclusion|cta|texte final)\s*[:=]\s*(.+)$/i);
    if (end) {
      plan.endText = unquote(end[1]);
      continue;
    }

    let rest = n;
    const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
      for (const m of rest.matchAll(re)) {
        fn(m);
        hit = true;
      }
      rest = rest.replace(re, " ");
    };

    // Ranges: "rush 2 de 0:03 à 0:10", "garde de 5s à 20s".
    take(new RegExp(String.raw`(?:rush|clip|plan|video|sequence|extrait)\s*(?:n[°o]?\s*)?(\d{1,2})\s*[:,]?\s*(?:garde\s*)?(?:de|entre|du|from)?\s*${TIME}\s*(?:a|-|et|au|jusqu'a|→|>|to)\s*${TIME}`, "g"), (m) => {
      const s = parseTime(m[2]);
      const e = parseTime(m[3]);
      if (s != null && e != null) c.ranges.set(Number(m[1]), { start: s, end: e });
    });
    take(new RegExp(String.raw`(?:garde|prends?|utilise|coupe|selectionne)\s*(?:seulement|juste|uniquement)?\s*(?:de|entre|du|a partir de)\s*${TIME}\s*(?:a|-|et|au|jusqu'a)\s*${TIME}`, "g"), (m) => {
      const s = parseTime(m[1]);
      const e = parseTime(m[2]);
      if (s != null && e != null) for (const i of targets()) c.ranges.set(i, { start: s, end: e });
    });
    // "coupe les 2 premières secondes (du rush 1)", "garde les 5 dernières secondes".
    take(/(coupe|enleve|supprime|retire|vire|garde|prends?)\s+(?:juste\s+|seulement\s+|uniquement\s+)?les\s+(\d{1,3}(?:[.,]\d+)?)\s*(premieres?|dernieres?)\s*(?:secondes?|s|sec)\b(?:\s*(?:du|de la|de|sur le)\s*(?:rush|clip|video|plan)\s*(\d{1,2}))?/g, (m) => {
      const v = Number(m[2].replace(",", "."));
      const keep = /^(garde|prend)/.test(m[1]);
      const firstPart = m[3].startsWith("premiere");
      for (const i of targets(m[4])) {
        if (keep) (firstPart ? c.keepFirst : c.keepLast).set(i, v);
        else (firstPart ? c.trimStart : c.trimEnd).set(i, v);
      }
    });
    // Removal and order.
    take(/(?:sans|enleve|supprime|retire|vire|n'utilise pas)\s+(?:le\s+)?(?:rush|clip|plan|video)\s*(\d{1,2})/g, (m) => c.removed.add(Number(m[1])));
    take(/ordre\s*:?\s*((?:\d{1,2}\s*(?:,|-|puis|et|>|→|\s)\s*)+\d{1,2})/g, (m) => {
      c.order = (m[1].match(/\d{1,2}/g) ?? []).map(Number);
    });
    take(/(?:commence|debute|ouvre)\s+(?:par|avec)\s+(?:le\s+)?(?:rush|clip|plan|video)\s*(\d{1,2})/g, (m) => (c.first = Number(m[1])));
    take(/(?:termine|finis|fini|conclus|fin)\s+(?:par|avec)\s+(?:le\s+)?(?:rush|clip|plan|video)\s*(\d{1,2})/g, (m) => (c.last = Number(m[1])));
    take(/inverse (?:l'|les? )?ordre|a l'envers|ordre inverse/g, () => (c.reverse = true));
    // Speed.
    take(/(accelere|ralentis?|ralenti)\s+(?:le\s+)?(?:rush|clip|plan|video)\s*(\d{1,2})(?:\s*(?:x|a|en)\s*(\d(?:[.,]\d)?)\s*x?)?/g, (m) => {
      const f = m[3] ? Number(m[3].replace(",", ".")) : m[1].startsWith("acc") ? 1.5 : 0.6;
      c.speeds.set(Number(m[2]), m[1].startsWith("acc") ? Math.max(f, 1.1) : Math.min(f, 0.9));
    });
    take(/(?:\bx\s?(1[.,]5|2|3)\b|\b(2|3)\s?x\b|vitesse\s*x?\s*(\d(?:[.,]\d)?))/g, (m) => (c.globalSpeed = Number((m[1] ?? m[2] ?? m[3]).replace(",", "."))));
    take(/\b(accelere|plus vite|speed ?up|timelapse)\b/g, () => (c.globalSpeed = c.globalSpeed === 1 ? 1.5 : c.globalSpeed));
    take(/\b(ralenti|slow ?mo(?:tion)?|au ralenti)\b/g, () => (c.globalSpeed = 0.6));
    // Duration and rhythm.
    take(/accroche\s*(?:pendant|de|sur|a l'ecran)\s*(\d{1,2})\s*(?:s|sec|secondes?)\b/g, (m) => (c.hookDuration = Math.min(Number(m[1]), 10)));
    take(new RegExp(String.raw`(?:duree|video de|dure|fais|en|max(?:imum)?|pas plus de|environ|total|longueur|format)\s*(?::|de)?\s*${TIME}`, "g"), (m) => {
      if (!/\d\s*(s|sec|secondes?|min|minutes?)\b|:/.test(m[1])) return;
      const t = parseTime(m[1]);
      if (t && t >= 3) c.target = Math.min(t, MAX_TOTAL);
    });
    take(/\b(dynamique|rythme|rythmee?|nerveux|plans? courts?|cuts? rapides?|montage rapide|enchaine vite)\b/g, () => (c.dynamic = true));
    // Format.
    take(/\b(carre|1:1|format carre)\b/g, () => {
      plan.width = 1080;
      plan.height = 1080;
      plan.formatLabel = "Carré 1:1 (fil Instagram)";
    });
    take(/\b(horizontal|paysage|16:9|youtube classique)\b/g, () => {
      plan.width = 1920;
      plan.height = 1080;
      plan.formatLabel = "Horizontal 16:9 (YouTube)";
    });
    take(/\b(vertical|9:16|tiktok|reels?|shorts?)\b/g, () => {});
    // Sound.
    take(/(sans (?:le )?son(?: d'origine| original| des rushs?)?|coupe (?:le )?son|muet|mute|pas de son|son coupe|sans audio|enleve (?:le )?son|sans la voix)/g, () => (plan.originalVolume = 0));
    take(/\b(sans musique|pas de musique)\b/g, () => (noMusic = true));
    take(/musique\s*(?:tres\s*)?(douce|basse|en fond|legere|discrete|faible|en arriere[- ]plan)/g, () => (musicVolume = 0.15));
    take(/musique\s*(?:tres\s*)?(forte|a fond|haute|puissante|qui claque)/g, () => (musicVolume = 0.7));
    take(/\b(musique|son de fond|bande[- ]son)\b/g, () => {});
    take(/(?:son|voix)\s*(?:d'origine|original)?\s*(?:plus\s*)?(fort|bas|faible)/g, (m) => (plan.originalVolume = m[1] === "fort" ? 1 : 0.45));
    // Look.
    take(/\b(noir et blanc|noir & blanc|n&b|n\/b|monochrome)\b/g, () => (plan.filter = "bw"));
    take(/\b(vintage|retro|sepia|old ?school|argentique)\b/g, () => (plan.filter = "vintage"));
    take(/\b(couleurs? vives?|sature|satures|punchy|plus de contraste|contraste|eclatant)\b/g, () => (plan.filter = "vivid"));
    take(/\b(teinte|tons?|couleurs?|filtre|ambiance|lumiere)\s+(chaude?s?|doree?s?|golden)\b|\bgolden hour\b/g, () => (plan.filter = "warm"));
    take(/\b(teinte|tons?|couleurs?|filtre|ambiance)\s+(froide?s?|bleutee?s?)\b/g, () => (plan.filter = "cool"));
    take(/\b(fondus?|transitions?|enchainements? doux|crossfade|fade)\b/g, () => (plan.transition = true));
    take(/\b(zoom|ken burns|effet cinema|zoom lent|mouvement de camera)\b/g, () => (plan.zoom = true));
    take(/\b(barre de progression|progress ?bar|barre de temps|jauge)\b/g, () => (plan.progressBar = true));
    take(/\b(abonne|abonnez|follow|suis[- ]moi)\w*/g, () => (wantsSubscribe = true));
    take(/\b(sous[- ]?titres?|captions?)\b/g, () => (wantsCaptions = true));

    if (!hit && n.replace(/[^a-z0-9]/g, "").length > 2) plan.notUnderstood.push(seg);
  }

  // — Build the clip list. —
  let order = videos.map((_, i) => i + 1);
  if (c.order) {
    const valid = c.order.filter((i) => i >= 1 && i <= videos.length);
    order = [...new Set(valid)];
    plan.understood.push(`Ordre : rush ${order.join(" → ")}`);
  }
  if (c.reverse) {
    order.reverse();
    plan.understood.push("Ordre inversé");
  }
  for (const [k, label] of [[c.first, "en premier"], [c.last, "en dernier"]] as const) {
    if (k == null) continue;
    if (k < 1 || k > videos.length) {
      plan.warnings.push(`Le rush ${k} n'existe pas (tu en as ${videos.length}).`);
      continue;
    }
    order = order.filter((i) => i !== k);
    if (label === "en premier") order.unshift(k);
    else order.push(k);
    plan.understood.push(`Rush ${k} ${label}`);
  }
  for (const r of c.removed) {
    if (r >= 1 && r <= videos.length) plan.understood.push(`Rush ${r} retiré`);
    else plan.warnings.push(`Le rush ${r} n'existe pas.`);
  }
  order = order.filter((i) => !c.removed.has(i));

  for (const i of order) {
    const v = videos[i - 1];
    if (!v) continue;
    const dur = v.duration || 0;
    let start = 0;
    let end = dur;
    const r = c.ranges.get(i);
    if (r) {
      start = r.start ?? 0;
      end = r.end ?? dur;
      if (start >= dur) {
        plan.warnings.push(`Rush ${i} : il ne dure que ${fmtTime(dur)}, impossible de commencer à ${fmtTime(start)}. Rush gardé en entier.`);
        start = 0;
        end = dur;
      } else if (end > dur) {
        plan.warnings.push(`Rush ${i} : coupé à sa fin réelle (${fmtTime(dur)}).`);
        end = dur;
      }
      if (end <= start) end = dur;
    }
    if (c.trimStart.has(i)) start = Math.min(start + c.trimStart.get(i)!, end - 0.5);
    if (c.trimEnd.has(i)) end = Math.max(end - c.trimEnd.get(i)!, start + 0.5);
    if (c.keepFirst.has(i)) end = Math.min(end, start + c.keepFirst.get(i)!);
    if (c.keepLast.has(i)) start = Math.max(start, end - c.keepLast.get(i)!);
    const speed = c.speeds.get(i) ?? c.globalSpeed;
    plan.clips.push({ rushId: v.id, label: `Rush ${i}`, start, end, speed });
  }
  for (const k of [...c.ranges.keys(), ...c.speeds.keys(), ...c.trimStart.keys(), ...c.trimEnd.keys()]) {
    if (k < 1 || k > videos.length) plan.warnings.push(`Le rush ${k} n'existe pas (tu en as ${videos.length}).`);
  }

  // Rhythm: short punchy cuts.
  if (c.dynamic) {
    for (const cl of plan.clips) cl.end = Math.min(cl.end, cl.start + DYNAMIC_CUT * cl.speed);
    plan.understood.push(`Rythme dynamique : plans de ${DYNAMIC_CUT} s maximum (début de chaque rush)`);
  }

  const outLen = (cl: ClipPlan) => (cl.end - cl.start) / cl.speed;
  let total = plan.clips.reduce((a, cl) => a + outLen(cl), 0);
  // Target duration: shorten every clip proportionally (keeps each beginning).
  if (c.target && total > c.target + 0.2) {
    const k = c.target / total;
    for (const cl of plan.clips) cl.end = cl.start + (cl.end - cl.start) * k;
    total = c.target;
    plan.understood.push(`Durée visée : ${fmtTime(c.target)} (chaque rush raccourci à la même proportion)`);
  } else if (c.target && total < c.target - 0.5) {
    plan.warnings.push(`Durée visée ${fmtTime(c.target)}, mais tes rushs ne font que ${fmtTime(total)} au total : la vidéo fera ${fmtTime(total)} (rien n'est rallongé artificiellement).`);
  }
  if (total > MAX_TOTAL) {
    const k = MAX_TOTAL / total;
    for (const cl of plan.clips) cl.end = cl.start + (cl.end - cl.start) * k;
    total = MAX_TOTAL;
    plan.warnings.push(`Vidéo limitée à ${fmtTime(MAX_TOTAL)} : précise les passages à garder pour choisir toi-même.`);
  }
  plan.total = Math.round(total * 10) / 10;

  // — Describe the plan back. —
  plan.understood.unshift(`Format ${plan.formatLabel}`);
  for (const cl of plan.clips) {
    const sp = cl.speed !== 1 ? ` · vitesse ×${cl.speed}` : "";
    plan.understood.push(`${cl.label} : ${fmtTime(cl.start)} → ${fmtTime(cl.end)}${sp}`);
  }
  if (plan.hook) {
    plan.hook.duration = c.hookDuration;
    plan.understood.push(`Accroche à l'écran pendant ${c.hookDuration} s : « ${plan.hook.text} »`);
  }
  if (plan.captions.length) plan.understood.push(`${plan.captions.length} texte(s) à l'écran, répartis sur la vidéo`);
  if (!plan.endText && wantsSubscribe) plan.endText = "Abonne-toi pour ne rien rater ⚡";
  if (plan.endText) plan.understood.push(`Texte de fin : « ${plan.endText} »`);
  if (plan.filter !== "none") plan.understood.push(`Filtre : ${{ bw: "noir et blanc", vintage: "vintage", vivid: "couleurs vives", warm: "teinte chaude", cool: "teinte froide" }[plan.filter]}`);
  if (plan.transition) plan.understood.push("Fondus entre les plans");
  if (plan.zoom) plan.understood.push("Zoom lent sur chaque plan");
  if (plan.progressBar) plan.understood.push("Barre de progression en haut");
  if (plan.originalVolume === 0) plan.understood.push("Son des rushs coupé");
  else if (plan.originalVolume < 1) plan.understood.push("Son des rushs baissé");

  const track = audios[0];
  if (track && !noMusic) {
    const vol = musicVolume ?? (plan.originalVolume === 0 ? 0.9 : 0.25);
    plan.music = { rushId: track.id, name: track.name, volume: vol };
    plan.understood.push(`Musique : ${track.name} à ${Math.round(vol * 100)} %`);
    if (audios.length > 1) plan.warnings.push("Une seule musique est utilisée (la première ajoutée).");
  } else if (musicVolume != null && !track) {
    plan.warnings.push("Tu demandes une musique : ajoute un fichier audio (MP3, M4A…) avec le bouton +.");
  }
  if (wantsCaptions && !plan.captions.length) plan.warnings.push("Sous-titres : écris le texte après « Sous-titres : » (phrases séparées par /). La transcription automatique de la voix n'est pas encore disponible.");
  if (!videos.length) plan.warnings.push("Ajoute au moins un rush vidéo avec le bouton +.");
  return plan;
}
