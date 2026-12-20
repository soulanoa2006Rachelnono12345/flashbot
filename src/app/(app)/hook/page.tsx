import { favoriteRefs, favorites, latestHooks, newsItem } from "@/lib/queries";
import { dateTime } from "@/lib/format";
import { HookBoard, type HookArticle } from "@/components/hook-board";
import { Empty } from "@/components/empty";

export const dynamic = "force-dynamic";

export default async function HookPage({ searchParams }: { searchParams: Promise<{ news?: string }> }) {
  const { news } = await searchParams;
  const [hooks, saved, favs] = await Promise.all([latestHooks(), favoriteRefs(), favorites()]);
  // Articles to choose from: favourite news, plus the one opened from a news page.
  const articles: HookArticle[] = favs
    .filter((f) => f.kind === "news" && f.ref_id)
    .map((f) => ({ id: f.ref_id!, title: String(f.payload.title ?? ""), category: String(f.payload.category ?? "") }));
  const picked = news && /^[0-9a-f-]{36}$/i.test(news) ? news : null;
  if (picked && !articles.some((a) => a.id === picked)) {
    const item = await newsItem(picked).catch(() => null);
    if (item) articles.unshift({ id: item.id, title: item.title, category: item.category });
  }
  return (
    <div className="tab-hook space-y-4">
      <div>
        <p className="label" style={{ color: "var(--color-hook)" }}>Les 3 premières secondes</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">5 accroches pour aujourd&apos;hui</h1>
        {hooks[0] && <p className="mt-1 text-xs text-[var(--color-muted)]">Dernières accroches : {dateTime(hooks[0].created_at)}</p>}
      </div>
      {hooks.length === 0 && (
        <Empty title="Aucune accroche pour l'instant">
          Choisissez un article et un ton puis appuyez sur le bouton : 5 accroches sont écrites pour vous.
        </Empty>
      )}
      <HookBoard initial={hooks} savedIds={saved} articles={articles} initialArticle={picked && articles.some((a) => a.id === picked) ? picked : null} />
    </div>
  );
}
