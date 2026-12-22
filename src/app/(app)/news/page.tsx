import Link from "next/link";
import { favoriteRefs, latestMarket, latestNews } from "@/lib/queries";
import { NewsFeed } from "@/components/news-feed";
import { MarketPanel } from "@/components/market-panel";
import { Empty } from "@/components/empty";
import { RunNotice } from "@/components/run-notice";
import { CATEGORY_ORDER, catStyle, clock, longDate, requestNow } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ cat?: string }> }) {
  const { cat } = await searchParams;
  const [items, saved, market] = await Promise.all([latestNews(), favoriteRefs(), latestMarket()]);
  const now = requestNow();
  const initialCat = (CATEGORY_ORDER as readonly string[]).includes(cat ?? "") ? cat! : CATEGORY_ORDER[0];
  const urgent = items.filter((i) => i.priority).slice(0, 3);
  const updated = items[0]?.created_at;

  return (
    <div className="tab-news">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <p className="label label-dot" style={{ color: "var(--color-news)" }}>Veille en continu</p>
          <h1 className="title-glow mt-1.5 text-[28px] font-black leading-tight tracking-tight first-letter:uppercase">{longDate(new Date(now).toISOString())}</h1>
        </div>
        {updated && (
          <Link href="/status" className="shrink-0 text-right text-[10px] leading-tight text-[var(--color-muted)]">
            Fil mis à jour
            <span className="mono block text-[15px] font-semibold text-white/85">{clock(updated)}</span>
          </Link>
        )}
      </div>

      {urgent.length > 0 && (
        <section className="card mb-4 space-y-2 overflow-hidden !border-rose-500/30 p-3.5 [background:radial-gradient(120%_100%_at_0%_0%,rgba(244,63,94,.18),transparent_60%),rgba(10,12,19,.85)]">
          <div className="scan absolute inset-x-0 top-0 h-px" style={{ ["--accent" as string]: "#f43f5e" }} />
          <p className="label label-dot !text-rose-300">À la une maintenant</p>
          {urgent.map((u) => (
            <Link key={u.id} href={`/news/${u.id}`} className="flex gap-2 text-[14px] font-semibold leading-snug">
              <span className="shrink-0">{catStyle(u.category).icon}</span>
              <span>{u.title}</span>
            </Link>
          ))}
        </section>
      )}

      {items.length === 0 ? (
        <Empty title="Aucune actualité pour l'instant">
          <RunNotice part="news" />
        </Empty>
      ) : (
        <NewsFeed items={items} savedIds={saved} now={now} initialCat={initialCat} market={<MarketPanel snapshot={market} now={now} />} />
      )}

      <p className="mt-6 px-1 text-center text-[10px] leading-relaxed text-[var(--color-muted)]">
        Le fil est renouvelé automatiquement toutes les 15 minutes à partir de 30+ sources (agences, médias français et internationaux, presse économique). Seuls les sujets des dernières 24 h sont retenus.
      </p>
    </div>
  );
}
