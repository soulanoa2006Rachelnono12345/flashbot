import Link from "next/link";
import { favoriteRefs, favorites, hooksFor, latestNews, newsItem } from "@/lib/queries";
import { CATEGORY_ORDER, catStyle, clock, relTime, requestNow } from "@/lib/format";
import { HookBoard } from "@/components/hook-board";
import { FreshBadge, QuoteChips, StatusBadge } from "@/components/news-card";
import { IconExternal } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function HookPage({ searchParams }: { searchParams: Promise<{ news?: string }> }) {
  const { news } = await searchParams;
  const now = requestNow();
  const id = news && /^[0-9a-f-]{36}$/i.test(news) ? news : null;

  if (id) {
    const [item, favs, saved, existing] = await Promise.all([newsItem(id), favorites(), favoriteRefs(), hooksFor(id)]);
    // An article that left the feed can still be used from its favourite snapshot.
    const snap = item ?? (favs.find((f) => f.kind === "news" && f.ref_id === id)?.payload as never as typeof item);
    if (!snap) {
      return (
        <div className="tab-hook space-y-4">
          <p className="card p-4 text-sm">Cet article n&apos;est plus disponible.</p>
          <Link href="/hook" className="btn btn-ghost w-full py-3">Choisir un autre article</Link>
        </div>
      );
    }
    const s = catStyle(snap.category);
    const when = snap.latest_at ?? snap.published_at;
    return (
      <div className="tab-hook space-y-4">
        <div className="flex items-center justify-between">
          <p className="label label-dot" style={{ color: "var(--color-hook)" }}>5 hooks pour cette actu</p>
          <Link href="/hook" className="text-xs text-[var(--color-muted)] underline">Changer d&apos;article</Link>
        </div>

        <section className="card space-y-2.5 p-4" style={{ borderColor: `${s.color}55` }}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="chip" style={{ background: `${s.color}1f`, color: s.color }}>{s.icon} {s.label}</span>
            <FreshBadge iso={when} now={now} />
            <StatusBadge status={snap.status} outlets={snap.outlets} />
          </div>
          <h1 className="text-[19px] font-black leading-snug tracking-tight">{snap.title}</h1>
          {snap.summary && <p className="text-[13px] leading-relaxed text-white/70"><span className="font-semibold text-white/85">Contexte : </span>{snap.summary}</p>}
          <QuoteChips quotes={snap.quotes} />
          <p className="flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--color-muted)]">
            {snap.published_at && <span>Publié {clock(snap.published_at)} · {relTime(when, now)}</span>}
            {snap.sources?.[0] && (
              <a href={snap.sources[0].url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                <IconExternal size={11} /> {snap.sources[0].name}{snap.sources.length > 1 ? ` +${snap.sources.length - 1}` : ""}
              </a>
            )}
          </p>
        </section>

        <HookBoard newsId={id} initial={existing} savedIds={saved} />
      </div>
    );
  }

  // No article chosen yet: pick one from favourites or today's feed.
  const [items, favs] = await Promise.all([latestNews(), favorites()]);
  const favNews = favs.filter((f) => f.kind === "news" && f.ref_id);
  return (
    <div className="tab-hook space-y-4">
      <div>
        <p className="label label-dot" style={{ color: "var(--color-hook)" }}>Les 3 premières secondes</p>
        <h1 className="title-glow mt-1.5 text-[28px] font-black leading-tight tracking-tight">Choisis une actu</h1>
        <p className="mt-1 text-[13px] text-[var(--color-muted)]">5 accroches seront écrites : Choc, Curiosité, Controverse, Chiffre, Urgence.</p>
      </div>

      {favNews.length > 0 && (
        <section className="space-y-2">
          <p className="label px-1">⭐ Mes favoris</p>
          {favNews.map((f) => (
            <PickRow key={f.id} id={f.ref_id!} title={String(f.payload.title ?? "")} category={String(f.payload.category ?? "")} meta={`ajouté ${relTime(f.created_at, now)}`} />
          ))}
        </section>
      )}

      {CATEGORY_ORDER.map((c) => {
        const list = items.filter((i) => i.category === c).sort((a, b) => a.rank - b.rank);
        if (!list.length) return null;
        const s = catStyle(c);
        return (
          <section key={c} className="space-y-2">
            <p className="label px-1" style={{ color: s.color }}>{s.icon} {s.label}</p>
            {list.map((i) => (
              <PickRow key={i.id} id={i.id} title={i.title} category={c} meta={`${i.priority ? "⚡ urgent · " : ""}${relTime(i.latest_at ?? i.published_at, now)}`} />
            ))}
          </section>
        );
      })}
      {items.length === 0 && favNews.length === 0 && <p className="card p-4 text-sm text-[var(--color-muted)]">Aucune actualité disponible pour l&apos;instant.</p>}
    </div>
  );
}

function PickRow({ id, title, category, meta }: { id: string; title: string; category: string; meta: string }) {
  const s = catStyle(category);
  return (
    <Link href={`/hook?news=${id}`} className="card flex items-center gap-3 p-3 active:opacity-80">
      <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: s.color, boxShadow: `0 0 12px ${s.color}` }} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[14px] font-semibold leading-snug">{title}</span>
        <span className="text-[11px] text-[var(--color-muted)]">{meta}</span>
      </span>
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-base" style={{ background: "rgba(255,122,26,.14)", color: "var(--color-hook)", boxShadow: "inset 0 0 0 1px rgba(255,122,26,.35)" }}>⚡</span>
    </Link>
  );
}
