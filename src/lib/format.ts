// Shared (server + client) display helpers.
export const TZ = "Europe/Paris";

export const CATEGORY_STYLE: Record<string, { color: string; label: string; icon: string }> = {
  "faits-divers": { color: "#f59e0b", label: "Faits divers", icon: "🚨" },
  finances: { color: "#22c55e", label: "Finances", icon: "📈" },
  "politique-fr": { color: "#60a5fa", label: "Politique française", icon: "🇫🇷" },
  international: { color: "#c084fc", label: "International", icon: "🌍" },
};
export const CATEGORY_ORDER = ["faits-divers", "finances", "politique-fr", "international"] as const;
export const catStyle = (c: string) => CATEGORY_STYLE[c] ?? { color: "#94a3b8", label: c, icon: "•" };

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

/** How fresh a story is, from the time of its latest article. */
export function freshness(iso: string | null | undefined, now = Date.now()): { label: string; color: string } {
  if (!iso) return { label: "Date inconnue", color: "#94a3b8" };
  const h = (now - new Date(iso).getTime()) / 3.6e6;
  if (h < 1) return { label: "Nouveau", color: "#f43f5e" };
  if (h < 6) return { label: "Récent", color: "#fb923c" };
  if (h < 24) return { label: "Aujourd'hui", color: "#94a3b8" };
  return { label: "Plus ancien", color: "#64748b" };
}

export function pct(p: number | null | undefined): string {
  if (p == null || Number.isNaN(p)) return "—";
  return `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
}
export const pctColor = (p: number | null | undefined) => (p == null ? "#94a3b8" : p > 0 ? "#22c55e" : p < 0 ? "#f43f5e" : "#94a3b8");

export function price(v: number, currency = ""): string {
  const digits = v >= 1000 ? 0 : v >= 10 ? 2 : 4;
  const n = v.toLocaleString("fr-FR", { minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits });
  const sym = currency === "USD" ? " $" : currency === "EUR" ? " €" : currency === "JPY" ? " ¥" : currency === "HKD" ? " HK$" : "";
  return n + sym;
}
