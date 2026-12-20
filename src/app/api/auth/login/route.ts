import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { passwordMatches } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE, SESSION_DAYS } from "@/lib/session";
import { env } from "@/lib/env";

function dbHelp(e: unknown): string {
  const code = (e as { code?: string }).code;
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[login] database error:", code, msg);
  if (code === "42P01") return "Les tables n'existent pas : exécutez db/schema.sql dans le SQL Editor de Supabase.";
  if (code === "28P01" || /password authentication/i.test(msg)) return "Mot de passe de la base refusé : vérifiez le mot de passe dans DATABASE_URL (Vercel).";
  if (/DATABASE_URL/.test(msg)) return "DATABASE_URL n'est pas configurée sur Vercel.";
  if (/ENOTFOUND|ECONNREFUSED|timeout|Tenant or user not found/i.test(msg)) return "Base inaccessible : vérifiez l'adresse DATABASE_URL (Transaction pooler, port 6543).";
  return `Erreur de base de données : ${msg.slice(0, 120)}`;
}

export async function POST(req: Request) {
  if (!env.appPassword()) return Response.json({ error: "APP_PASSWORD n'est pas configuré sur Vercel." }, { status: 500 });
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.trim().length < 32) {
    return Response.json({ error: "AUTH_SECRET manquant ou trop court (32 caractères minimum) sur Vercel." }, { status: 500 });
  }
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const sql = db();
  let n: number;
  try {
    [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from login_attempts where ip = ${ip} and not ok and at > now() - interval '15 minutes'`;
  } catch (e) {
    return Response.json({ error: dbHelp(e) }, { status: 500 });
  }
  if (n >= 5) return Response.json({ error: "Trop de tentatives. Réessayez dans 15 minutes." }, { status: 429 });

  const body = (await req.json().catch(() => ({}))) as { password?: string };
  const ok = typeof body.password === "string" && passwordMatches(body.password.trim());
  await sql`insert into login_attempts (ip, ok) values (${ip}, ${ok})`;
  await sql`delete from login_attempts where at < now() - interval '1 day'`;
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: `Mot de passe incorrect (${4 - n} essai(s) restant(s) avant blocage de 15 min)` }, { status: 401 });
  }
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(env.authSecret()), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return Response.json({ ok: true });
}
