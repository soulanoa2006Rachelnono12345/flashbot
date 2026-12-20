import { requireAuth } from "@/lib/auth";
import { newsItem, savePrep } from "@/lib/queries";
import { prepareVideo } from "@/lib/ai";
import { errorMessage } from "@/lib/collect/http";

export const maxDuration = 120;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAuth();
  if (denied) return denied;
  const { id } = await ctx.params;
  const { force } = (await req.json().catch(() => ({}))) as { force?: boolean };
  const item = await newsItem(id);
  if (!item) return Response.json({ error: "Actualité introuvable" }, { status: 404 });
  if (item.prep && !force) return Response.json({ prep: item.prep });
  try {
    const prep = await prepareVideo(item);
    await savePrep(id, prep);
    return Response.json({ prep });
  } catch (e) {
    return Response.json({ error: errorMessage(e) }, { status: 500 });
  }
}
