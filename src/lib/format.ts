// Shared (server + client) display helpers.
export const TZ = "Europe/Paris";

export const CATEGORY_STYLE: Record<string, { color: string; label: string }> = {
  "économie": { color: "#22c55e", label: "Économie" },
  politique: { color: "#60a5fa", label: "Politique" },
  international: { color: "#22d3ee", label: "International" },
  "société": { color: "#f59e0b", label: "Société" },
  "tech & IA": { color: "#c084fc", label: "Tech & IA" },
  insolite: { color: "#f472b6", label: "Insolite" },
  "polémique": { color: "#f87171", label: "Polémique" },
  culture: { color: "#facc15", label: "Culture" },
  viral: { color: "#fb923c", label: "Viral" },
};
export const catStyle = (c: string) => CATEGORY_STYLE[c] ?? { color: "#94a3b8", label: c };

export function relTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const diff = Math.max(0, now - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "à l'instant";
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  const d = Math.floor(diff / 86400);
  return d === 1 ? "hier" : `il y a ${d} j`;
}

export function clock(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function longDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
}

export function shortDate(ymd: string): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(ymd + "T12:00:00Z"));
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Request time for server components (pages are rendered per request). */
export const requestNow = () => Date.now();

export const VIRALITY_LEVEL: Record<string, number> = { faible: 1, moyen: 2, "élevé": 3 };
