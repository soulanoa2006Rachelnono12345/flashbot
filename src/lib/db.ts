import "server-only";
import postgres from "postgres";
import { env } from "./env";

declare global {
  var __flashbotSql: ReturnType<typeof postgres> | undefined;
}

/** One pooled client per server instance. `prepare: false` keeps it compatible with the Supabase pooler. */
export function db() {
  if (!globalThis.__flashbotSql) {
    globalThis.__flashbotSql = postgres(env.databaseUrl(), {
      prepare: false,
      max: 5,
      idle_timeout: 20,
      connect_timeout: 15,
      transform: { undefined: null },
      onnotice: () => {},
    });
  }
  return globalThis.__flashbotSql;
}
