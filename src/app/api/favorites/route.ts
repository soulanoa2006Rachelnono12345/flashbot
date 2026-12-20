import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { favorites } from "@/lib/queries";

const KINDS = ["news", "trend", "hook"];

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;
  return Response.json({ favorites: await favorites() });
}

/** Toggle: saves a snapshot of the item, or removes it if already saved. */
export async function POST(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { kind?: string; refId?: string; payload?: Record<string, unknown>; note?: string } | null;
  if (!body || !KINDS.includes(body.kind ?? "") || !body.refId || !/^[0-9a-f-]{36}$/i.test(body.refId)) {
    return Response.json({ error: "Requête invalide" }, { status: 400 });
  }
  const sql = db();
  const del = await sql`delete from favorites where kind = ${body.kind!} and ref_id = ${body.refId} returning id`;
  if (del.length) return Response.json({ saved: false });
  const table = body.kind === "news" ? sql`news_items` : body.kind === "trend" ? sql`trends` : sql`hooks`;
  const rows = await sql`select * from ${table} where id = ${body.refId}`;
  if (!rows.length) return Response.json({ error: "Élément introuvable" }, { status: 404 });
  await sql`insert into favorites (kind, ref_id, payload, note) values (${body.kind!}, ${body.refId}, ${sql.json(JSON.parse(JSON.stringify(rows[0])))}, ${body.note ?? null})`;
  return Response.json({ saved: true });
}

export async function DELETE(req: Request) {
  const denied = await requireAuth();
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Requête invalide" }, { status: 400 });
  await db()`delete from favorites where id = ${id}`;
  return Response.json({ ok: true });
}
