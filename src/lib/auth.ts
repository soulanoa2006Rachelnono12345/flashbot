import "server-only";
import { cookies } from "next/headers";
import { timingSafeEqual, createHash } from "node:crypto";
import { env } from "./env";
import { SESSION_COOKIE, verifySessionToken } from "./session";

export async function isAuthenticated(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, process.env.AUTH_SECRET);
}

/** For route handlers: returns a 401 Response when the caller is not logged in. */
export async function requireAuth(): Promise<Response | null> {
  if (await isAuthenticated()) return null;
  return Response.json({ error: "Non authentifié" }, { status: 401 });
}

export function passwordMatches(input: string): boolean {
  const expected = env.appPassword();
  if (!expected) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/** Cron / automation calls authenticate with `Authorization: Bearer <CRON_SECRET>`. */
export function isCronAuthorized(req: Request): boolean {
  const secret = env.cronSecret();
  if (!secret) return false;
  const header = req.headers.get("authorization") ?? "";
  const a = createHash("sha256").update(header).digest();
  const b = createHash("sha256").update(`Bearer ${secret}`).digest();
  return timingSafeEqual(a, b);
}
