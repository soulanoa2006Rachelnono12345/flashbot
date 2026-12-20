import Link from "next/link";
import { editionDates, favoriteRefs, latestNews, newsForDate } from "@/lib/queries";
import { NewsFeed } from "@/components/news-feed";
import { Empty } from "@/components/empty";
import { longDate, requestNow, shortDate } from "@/lib/format";
import { IconAlert } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function NewsPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  const validDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
  const [items, dates, saved] = await Promise.all([validDate ? newsForDate(validDate) : latestNews(), editionDates(), favoriteRefs()]);
  const current = validDate ?? items[0]?.edition_date ?? null;
  const isArchive = Boolean(validDate && dates[0] && validDate !== dates[0]);
  const now = requestNow();

  return (
    <div className="tab-news">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <p className="label" style={{ color: "var(--color-news)" }}>{isArchive ? "Archive" : "Sélection du jour"}</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight first-letter:uppercase">
            {current ? (isArchive ? shortDate(current) : longDate(new Date().toISOString())) : "Actualités"}
          </h1>
        </div>
        {items.length > 0 && <span className="font-mono text-xs text-[var(--color-muted)]">{items.length} sujets</span>}
      </div>

      {dates.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
          {dates.slice(0, 14).map((d, i) => {
            const on = d === current;
            return (
              <Link key={d} href={i === 0 ? "/news" : `/news?date=${d}`} className={`chip px-3 py-1.5 text-[11px] ${on ? "bg-white text-black" : "bg-[var(--color-surface-2)] text-[var(--color-muted)]"}`}>
                {i === 0 ? "Aujourd'hui" : shortDate(d)}
              </Link>
            );
          })}
        </div>
      )}

      {items.length > 0 && !items[0].ai && (
        <div className="card mb-4 flex gap-3 border-amber-500/30 p-3 text-xs leading-relaxed text-amber-200/90">
          <IconAlert size={18} className="shrink-0 text-amber-400" />
          <span>Sélection automatique sans analyse IA (clé Anthropic absente ou erreur). Les articles sont réels et classés par couverture médiatique ; les angles et analyses apparaîtront dès que l&apos;IA sera disponible.</span>
        </div>
      )}

      {items.length === 0 ? (
        <Empty title="Aucune actualité pour l'instant">
          Appuyez sur <b>Actualiser</b> en haut à droite pour lancer la première collecte. Les actualisations automatiques prendront ensuite le relais.
        </Empty>
      ) : (
        <NewsFeed items={items} savedIds={saved} now={now} />
      )}
    </div>
  );
}
