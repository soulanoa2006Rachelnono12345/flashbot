import "server-only";

function opt(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export const env = {
  databaseUrl: () => {
    const v = opt("DATABASE_URL");
    if (!v) throw new Error("DATABASE_URL n'est pas configurée");
    return v;
  },
  authSecret: () => {
    const v = opt("AUTH_SECRET");
    if (!v || v.length < 32) throw new Error("AUTH_SECRET manquant ou trop court (32 caractères minimum)");
    return v;
  },
  appPassword: () => opt("APP_PASSWORD"),
  cronSecret: () => opt("CRON_SECRET"),
  anthropicKey: () => opt("ANTHROPIC_API_KEY"),
  anthropicModel: () => opt("ANTHROPIC_MODEL") ?? "claude-opus-5-5",
  youtubeKey: () => opt("YOUTUBE_API_KEY"),
  webSearch: () => opt("ENABLE_WEB_SEARCH") !== "false",
  timezone: () => opt("APP_TIMEZONE") ?? "Europe/Paris",
};

/** Edition date (YYYY-MM-DD) in the app time zone. */
export function editionDate(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: env.timezone() }).format(d);
}
