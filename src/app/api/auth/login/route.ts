import { cookies, headers } from "next/headers";
import { db } from "@/lib/db";
import { passwordMatches } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE, SESSION_DAYS } from "@/lib/session";
import { env } from "@/lib/env";

export async function POST(req: Request) {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const sql = db();
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from login_attempts where ip = ${ip} and not ok and at > now() - interval '15 minutes'`;
  if (n >= 5) return Response.json({ error: "Trop de tentatives. Réessayez dans 15 minutes." }, { status: 429 });

  if (!env.appPassword()) return Response.json({ error: "APP_PASSWORD n'est pas configuré sur le serveur." }, { status: 500 });
  const body = (await req.json().catch(() => ({}))) as { password?: string };
  const ok = typeof body.password === "string" && passwordMatches(body.password);
  await sql`insert into login_attempts (ip, ok) values (${ip}, ${ok})`;
  await sql`delete from login_attempts where at < now() - interval '1 day'`;
  if (!ok) {
    await new Promise((r) => setTimeout(r, 600));
    return Response.json({ error: "Mot de passe incorrect" }, { status: 401 });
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
