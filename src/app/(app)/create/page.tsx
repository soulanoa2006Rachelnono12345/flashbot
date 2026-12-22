import { favorites, newsItem } from "@/lib/queries";
import { CreateStudio } from "@/components/create-studio";

export const dynamic = "force-dynamic";

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ news?: string; hook?: string }> }) {
  const { news, hook } = await searchParams;
  const id = news && /^[0-9a-f-]{36}$/i.test(news) ? news : null;
  let title: string | null = null;
  if (id) {
    const item = await newsItem(id).catch(() => null);
    title = item?.title ?? null;
    if (!title) {
      const fav = (await favorites().catch(() => [])).find((f) => f.kind === "news" && f.ref_id === id);
      title = fav ? String(fav.payload.title ?? "") || null : null;
    }
  }
  const h = hook?.trim().slice(0, 300) || null;
  return <CreateStudio newsId={id} newsTitle={title} hook={h} />;
}
