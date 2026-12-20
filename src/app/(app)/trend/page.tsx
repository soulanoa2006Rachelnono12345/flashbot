import Link from "next/link";
import { favoriteRefs, latestTrends, type Trend } from "@/lib/queries";
import { dateTime } from "@/lib/format";
import { FavButton } from "@/components/fav-button";
import { Empty } from "@/components/empty";
import { RunNotice } from "@/components/run-notice";
import { SafeImg } from "@/components/safe-img";
import { IconExternal } from "@/components/icons";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "sujets", label: "🔥 Sujets tendance" },
  { id: "videos", label: "😂 Vidéos humour" },
] as const;

export default async function TrendPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const active = tab === "videos" ? "videos" : "sujets";
  const [trends, saved] = await Promise.all([latestTrends(), favoriteRefs()]);
  const subjects = trends.filter((t) => (t.kind ?? "sujet") === "sujet");
  const videos = trends.filter((t) => t.kind === "video");
  const list = active === "videos" ? videos : subjects;

  return (
    <div className="tab-trend space-y-4">
      <div>
        <p className="label" style={{ color: "var(--color-trend)" }}>Ce qui fait parler</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">Tendances du jour</h1>
        {trends[0] && <p className="mt-1 text-xs text-[var(--color-muted)]">Mises à jour {dateTime(trends[0].detected_at)}</p>}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {TABS.map((t) => {
          const n = t.id === "videos" ? videos.length : subjects.length;
          const on = t.id === active;
          return (
            <Link
              key={t.id}
              href={t.id === "sujets" ? "/trend" : "/trend?tab=videos"}
              className={`rounded-xl border px-3 py-2.5 text-center text-sm font-semibold ${on ? "border-[var(--color-trend)] bg-[var(--color-trend)]/15 text-white" : "border-[var(--color-line)] text-[var(--color-muted)]"}`}
            >
              {t.label} <span className="font-mono text-xs opacity-70">{n}</span>
            </Link>
          );
        })}
      </div>

      {list.length === 0 ? (
        <Empty title={active === "videos" ? "Pas encore de vidéos tendance" : "Pas encore de sujets tendance"}>
          <RunNotice part="trends" />
        </Empty>
      ) : active === "videos" ? (
        <div className="grid grid-cols-2 gap-3">
          {list.map((t, i) => <VideoCard key={t.id} t={t} i={i} saved={saved.includes(t.id)} />)}
        </div>
      ) : (
        <div className="space-y-2.5">
          {list.map((t, i) => <SubjectCard key={t.id} t={t} i={i} saved={saved.includes(t.id)} />)}
        </div>
      )}

      <p className="px-1 text-[11px] leading-relaxed text-[var(--color-muted)]">
        {active === "videos"
          ? "TikTok et Instagram ne partagent pas leurs vidéos tendance : FLASHBOT reprend les vidéos drôles les plus vues du jour sur les plateformes ouvertes."
          : "Hashtags qui montent sur TikTok, recherches qui explosent sur Google et actus reprises par le plus de médias. Le sport est mis de côté."}
      </p>
    </div>
  );
}

function SubjectCard({ t, i, saved }: { t: Trend; i: number; saved: boolean }) {
  return (
    <article className="card fade-in flex gap-3 p-3.5" style={{ animationDelay: `${i * 30}ms` }}>
      <span className="w-6 shrink-0 pt-0.5 text-right font-mono text-sm font-bold text-[var(--color-trend)]">{t.rank}</span>
      <div className="min-w-0 flex-1 space-y-1">
        <h2 className="text-[16px] font-bold leading-snug">{t.name}</h2>
        {t.description && <p className="text-[13px] leading-relaxed text-white/75">{t.description}</p>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] text-[var(--color-muted)]">
          {t.evolution && <span className="font-semibold text-[var(--color-trend)]">📈 {t.evolution}</span>}
          <span>{t.platform}</span>
          {t.example_url && (
            <a href={t.example_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline decoration-white/20">
              <IconExternal size={12} /> Voir
            </a>
          )}
        </div>
      </div>
      <FavButton kind="trend" refId={t.id} initial={saved} />
    </article>
  );
}

function VideoCard({ t, i, saved }: { t: Trend; i: number; saved: boolean }) {
  const body = (
    <>
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-black/40">
        {t.image_url ? (
          <SafeImg src={t.image_url} label="vidéo" color="#a35cff" className="h-full w-full" />
        ) : (
          <div className="grid h-full place-items-center text-4xl">😂</div>
        )}
        <span className="absolute left-2 top-2 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[11px] font-bold">#{t.rank}</span>
        <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px]">{t.platform}</span>
      </div>
      <div className="space-y-1 p-2.5">
        <p className="line-clamp-3 text-[13px] font-semibold leading-snug">{t.name}</p>
        <p className="truncate text-[11px] text-[var(--color-muted)]">{[t.evolution, t.description].filter(Boolean).join(" · ")}</p>
      </div>
    </>
  );
  return (
    <article className="card fade-in relative overflow-hidden" style={{ animationDelay: `${i * 30}ms` }}>
      {t.example_url ? (
        <a href={t.example_url} target="_blank" rel="noopener noreferrer" className="block">{body}</a>
      ) : body}
      <div className="absolute right-1.5 top-1.5"><FavButton kind="trend" refId={t.id} initial={saved} /></div>
    </article>
  );
}
