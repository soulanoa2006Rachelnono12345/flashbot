import Link from "next/link";
import type { NewsItem } from "@/lib/queries";
import { catStyle, clock, freshness, pct, pctColor, relTime } from "@/lib/format";
import { FavButton } from "./fav-button";
import { SafeImg } from "./safe-img";

export function CategoryChip({ category }: { category: string }) {
  const s = catStyle(category);
  return <span className="chip" style={{ background: `${s.color}1f`, color: s.color }}>{s.icon} {s.label}</span>;
}

/** "Confirmé par N médias" or "Une seule source pour l'instant". */
export function StatusBadge({ status, outlets }: { status: string; outlets?: number }) {
  if (status === "confirmé") {
    return <span className="chip bg-emerald-500/10 text-emerald-300">✓ {outlets && outlets > 1 ? `${outlets} médias` : "Confirmé"}</span>;
  }
  return <span className="chip bg-amber-500/10 text-amber-300">◐ Source unique</span>;
}

export function FreshBadge({ iso, now }: { iso: string | null; now: number }) {
  const f = freshness(iso, now);
  return <span className="chip" style={{ background: `${f.color}1a`, color: f.color }}>{f.label === "Nouveau" ? "● " : ""}{f.label}</span>;
}

export function UrgentBadge() {
  return <span className="chip mono animate-pulse bg-rose-500/20 font-bold tracking-widest text-rose-300 shadow-[0_0_16px_-4px_#f43f5e]">⚡ URGENT</span>;
}

export function QuoteChips({ quotes }: { quotes: NewsItem["quotes"] }) {
  if (!quotes?.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {quotes.map((q) => (
        <span key={q.symbol} className="chip border border-white/10 bg-black/30 font-mono text-[11px]" title={`Cours à ${clock(q.at)}`}>
          {q.name} <span style={{ color: pctColor(q.changePct) }}>{pct(q.changePct)}</span>
        </span>
      ))}
    </div>
  );
}

export function NewsCard({ item, saved, index, now, big }: { item: NewsItem; saved: boolean; index: number; now: number; big?: boolean }) {
  const s = catStyle(item.category);
  const when = item.latest_at ?? item.published_at;
  return (
    <article
      className="card fade-in relative overflow-hidden"
      style={{ animationDelay: `${Math.min(index, 8) * 35}ms`, borderColor: item.priority ? "rgba(244,63,94,.45)" : undefined }}
    >
      <span className="absolute left-0 top-5 h-10 w-[3px] rounded-r-full" style={{ background: s.color, boxShadow: `0 0 14px 1px ${s.color}` }} />
      <Link href={`/news/${item.id}`} className="block active:opacity-80">
        {big && item.image_url && (
          <div className="relative m-1.5 aspect-[16/8] overflow-hidden rounded-[18px] bg-[var(--color-surface-2)]">
            <SafeImg src={item.image_url} label={s.label} color={s.color} eager={index < 2} className="h-full w-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0c13] via-[#0a0c13]/20 to-transparent" />
          </div>
        )}
        <div className="flex gap-3 p-4 pb-2.5">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {item.priority && <UrgentBadge />}
              <FreshBadge iso={when} now={now} />
              <StatusBadge status={item.status} outlets={item.outlets} />
            </div>
            <h2 className={`${big ? "text-[18px]" : "text-[16px]"} font-bold leading-snug tracking-tight`}>{item.title}</h2>
            {item.summary && <p className={`${big ? "line-clamp-3" : "line-clamp-2"} text-[13px] leading-relaxed text-white/65`}>{item.summary}</p>}
            <QuoteChips quotes={item.quotes} />
          </div>
          {!big && item.image_url && (
            <div className="h-[76px] w-[76px] shrink-0 overflow-hidden rounded-2xl bg-[var(--color-surface-2)] ring-1 ring-white/10">
              <SafeImg src={item.image_url} label="" color={s.color} className="h-full w-full" />
            </div>
          )}
        </div>
      </Link>
      <div className="flex items-center gap-2 px-4 pb-3.5">
        <p className="mono min-w-0 flex-1 truncate text-[10.5px] text-[var(--color-muted)]">
          <span className="text-white/70">{item.sources[0]?.name}</span>
          {item.sources.length > 1 && <span> +{item.sources.length - 1}</span>}
          {item.published_at && <span> · publié {clock(item.published_at)}</span>}
          {when && <span> · {relTime(when, now)}</span>}
        </p>
        <Link href={`/hook?news=${item.id}`} className="btn h-8 shrink-0 rounded-xl px-3 text-[12px] font-bold" style={{ background: "linear-gradient(135deg,#ff9a3d,#ff6a00)", color: "#140800", boxShadow: "0 6px 20px -8px #ff7a1a" }}>
          ⚡ Hooks
        </Link>
        <FavButton kind="news" refId={item.id} initial={saved} />
      </div>
    </article>
  );
}
