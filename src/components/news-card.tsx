import Link from "next/link";
import type { NewsItem } from "@/lib/queries";
import { catStyle, relTime, VIRALITY_LEVEL } from "@/lib/format";
import { FavButton } from "./fav-button";
import { SafeImg } from "./safe-img";

export function ViralityMeter({ level, label }: { level: string | null; label?: boolean }) {
  if (!level) return null;
  const n = VIRALITY_LEVEL[level] ?? 0;
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-muted)]" title={`Potentiel ${level}`}>
      <span className="flex items-end gap-[3px]">
        {[1, 2, 3].map((i) => (
          <span key={i} className="w-[4px] rounded-sm" style={{ height: 4 + i * 3, background: i <= n ? "var(--accent)" : "#2a2e3a" }} />
        ))}
      </span>
      {label && <span>Potentiel {level}</span>}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "confirmé") return null;
  const color = status === "non confirmé" ? "#f87171" : "#fbbf24";
  return (
    <span className="chip" style={{ background: `${color}1f`, color }}>
      ● {status === "non confirmé" ? "Non confirmé" : "En développement"}
    </span>
  );
}

export function CategoryChip({ category }: { category: string }) {
  const s = catStyle(category);
  return <span className="chip" style={{ background: `${s.color}1f`, color: s.color }}>{s.label}</span>;
}

export function NewsCard({ item, saved, index, now }: { item: NewsItem; saved: boolean; index: number; now: number }) {
  const lead = item.sources[0]?.name;
  return (
    <Link href={`/news/${item.id}`} className="card fade-in block overflow-hidden active:scale-[0.99] transition" style={{ animationDelay: `${index * 40}ms` }}>
      {item.image_url ? (
        <div className="relative aspect-[16/8] w-full overflow-hidden bg-[var(--color-surface-2)]">
          <SafeImg src={item.image_url} label={catStyle(item.category).label} color={catStyle(item.category).color} eager={index < 2} className="h-full w-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0f1116] via-transparent to-black/30" />
          <span className="absolute left-3 top-3 font-mono text-xs font-bold text-white/90 drop-shadow">#{item.rank}</span>
          <FavButton kind="news" refId={item.id} initial={saved} className="absolute right-3 top-3" />
        </div>
      ) : (
        <div className="flex items-center justify-between px-4 pt-4">
          <span className="font-mono text-xs font-bold text-[var(--color-muted)]">#{item.rank}</span>
          <FavButton kind="news" refId={item.id} initial={saved} />
        </div>
      )}
      <div className="space-y-2.5 p-4 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <CategoryChip category={item.category} />
          {item.priority && <span className="chip bg-[var(--accent)]/15 text-[var(--accent)]">⚡ À traiter</span>}
          <StatusBadge status={item.status} />
        </div>
        <h2 className="text-[17px] font-bold leading-snug tracking-tight">{item.title}</h2>
        <p className="line-clamp-3 text-sm leading-relaxed text-white/65">{item.summary}</p>
        <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-[var(--color-muted)]">
          <span className="truncate">
            {lead}
            {item.sources.length > 1 && <span className="text-white/40"> +{item.sources.length - 1} source{item.sources.length > 2 ? "s" : ""}</span>}
            {item.published_at && <span> · {relTime(item.published_at, now)}</span>}
          </span>
          <ViralityMeter level={item.virality} />
        </div>
      </div>
    </Link>
  );
}
