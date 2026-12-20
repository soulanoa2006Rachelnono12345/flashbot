import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { passwordMatches } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE, SESSION_DAYS } from "@/lib/session";
import { env } from "@/lib/env";

/** Non-secret description of DATABASE_URL (host, port, user shape) to diagnose typos. */
function describeUrl(): string {
  const raw = process.env.DATABASE_URL ?? "";
  if (/\[YOUR-[A-Z-]*PASSWORD\]/i.test(raw)) return " — « [YOUR-…-PASSWORD] » est encore dans l'adresse : remplacez-le par votre mot de passe (sans crochets).";
  if (/^\s*["']|["']\s*$/.test(raw)) return " — la valeur est entourée de guillemets : retirez-les.";
  if (/^\s*DATABASE_URL\s*=/.test(raw)) return " — la valeur commence par « DATABASE_URL= » : ne gardez que postgresql://…";
  try {
    const u = new URL(raw.trim());
    const tips: string[] = [];
    if (!u.hostname.includes("supabase")) {
      return ` — adresse mal découpée (hôte lu : « ${u.hostname || "vide"} ») : le mot de passe contient sans doute @ # / ? : ou %. Réinitialisez-le dans Supabase avec seulement lettres et chiffres.`;
    }
    if (u.hostname.startsWith("db.") && u.hostname.endsWith(".supabase.co")) tips.push("c'est l'adresse « Direct connection » : prenez « Transaction pooler »");
    if (u.port !== "6543") tips.push(`port ${u.port || "absent"} au lieu de 6543`);
    if (u.hostname.includes("pooler.supabase.com") && !u.username.includes(".")) tips.push("l'utilisateur doit être postgres.<id-du-projet>");
    return ` — adresse utilisée : ${u.hostname}:${u.port || "?"}${tips.length ? ` (${tips.join(" ; ")})` : ""}.`;
  } catch {
    return " — l'adresse est illisible : si le mot de passe contient @ # / ? : ou %, choisissez-en un avec seulement lettres et chiffres.";
  }
}

function dbHelp(e: unknown): string {
  const code = (e as { code?: string }).code;
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[login] database error:", code, msg);
  const where = describeUrl();
  if (/tenant.{0,80}not found/i.test(msg) || code === "XX000") {
    return `Supabase ne trouve pas ce projet à cette adresse : copiez l'adresse exacte depuis Supabase → Connect → Transaction pooler (hôte aws-0 ou aws-1, identifiant postgres.<projet>)${where} Détail : ${msg.replace(/postgres\.[a-z0-9]+/gi, "postgres.***").slice(0, 120)}`;
  }
  if (code === "42P01") return "Les tables n'existent pas : exécutez db/schema.sql dans le SQL Editor de Supabase.";
  if (code === "28P01" || /password authentication/i.test(msg)) return `Mot de passe de la base refusé : vérifiez le mot de passe dans DATABASE_URL (Vercel)${where}`;
  if (/DATABASE_URL/.test(msg)) return "DATABASE_URL n'est pas configurée sur Vercel.";
  if (/ENOTFOUND|ECONNREFUSED|timeout|Tenant or user not found/i.test(msg)) return `Base inaccessible (${code ?? msg.slice(0, 40)})${where}`;
  return `Erreur de base de données : ${msg.slice(0, 120)}${where}`;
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
