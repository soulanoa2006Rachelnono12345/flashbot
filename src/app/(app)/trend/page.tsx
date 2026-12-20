import { favoriteRefs, latestSignals, latestTrends } from "@/lib/queries";
import { MANUAL_TREND_LINKS, TREND_SOURCES } from "@/lib/sources";
import { dateTime } from "@/lib/format";
import { FavButton } from "@/components/fav-button";
import { CopyButton } from "@/components/copy-button";
import { Empty } from "@/components/empty";
import { RunNotice } from "@/components/run-notice";
import { IconExternal } from "@/components/icons";

export const dynamic = "force-dynamic";

const FRESH: Record<string, { color: string; label: string }> = {
  "vérifiée": { color: "#34d399", label: "Fraîcheur vérifiée" },
  probable: { color: "#fbbf24", label: "Fraîcheur probable" },
  "non vérifiable": { color: "#94a3b8", label: "Fraîcheur non vérifiable" },
};

export default async function TrendPage() {
  const [trends, signals, saved] = await Promise.all([latestTrends(), latestSignals(), favoriteRefs()]);
  const srcName = (id: string) => TREND_SOURCES.find((s) => s.id === id)?.name ?? id;

  return (
    <div className="tab-trend space-y-4">
      <div>
        <p className="label" style={{ color: "var(--color-trend)" }}>Ce qui fait parler</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">{trends.length > 0 ? `${trends.length} tendance${trends.length > 1 ? "s" : ""} du moment` : "Tendances du moment"}</h1>
        {trends[0] && <p className="mt-1 text-xs text-[var(--color-muted)]">Détectées {dateTime(trends[0].detected_at)}{trends[0].ai === false ? " · classées d'après les signaux publics (sans IA)" : ""}</p>}
      </div>

      {trends.length === 0 ? (
        <Empty title="Pas encore de tendances">
          <RunNotice part="trends" />
        </Empty>
      ) : (
        trends.map((t, i) => {
          const f = FRESH[t.freshness] ?? FRESH["non vérifiable"];
          return (
            <article key={t.id} className="card fade-in space-y-3 p-4" style={{ animationDelay: `${i * 50}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="chip bg-[var(--color-trend)]/15 text-[var(--color-trend)]">{t.platform}</span>
                    <span className="chip" style={{ background: `${f.color}1a`, color: f.color }}>{f.label}</span>
                  </div>
                  <h2 className="text-lg font-bold leading-snug"><span className="mr-1.5 font-mono text-sm text-[var(--color-muted)]">0{t.rank}</span>{t.name}</h2>
                </div>
                <FavButton kind="trend" refId={t.id} initial={saved.includes(t.id)} />
              </div>
              <p className="text-[15px] leading-relaxed text-white/85">{t.description}</p>
              {t.why_now && <div><p className="label mb-1">Pourquoi ça marche</p><p className="text-sm leading-relaxed text-white/75">{t.why_now}</p></div>}
              {t.format_example && <div className="rounded-xl bg-black/30 p-3"><p className="label mb-1">Format à reproduire</p><p className="text-sm leading-relaxed">{t.format_example}</p></div>}
              {t.adaptation && (
                <div className="rounded-xl border border-[var(--color-trend)]/30 bg-[var(--color-trend)]/5 p-3">
                  <div className="mb-1 flex items-center justify-between"><p className="label !text-[var(--color-trend)]">Pour mon contenu</p><CopyButton text={t.adaptation} className="!px-2 !py-1" /></div>
                  <p className="text-sm leading-relaxed">{t.adaptation}</p>
                </div>
              )}
              {t.evolution && <p className="text-xs text-[var(--color-muted)]">📈 {t.evolution}</p>}
              {t.ai === false && t.example_url && (
                <a href={t.example_url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost w-full justify-center py-2 text-xs"><IconExternal size={14} /> Voir la source</a>
              )}
              {(t.example_url || t.evidence.length > 0) && (
                <details className="group">
                  <summary className="cursor-pointer list-none text-xs font-semibold text-[var(--color-trend)]">Preuves & exemples ({t.evidence.length + (t.example_url ? 1 : 0)}) ▾</summary>
                  <ul className="mt-2 space-y-1.5">
                    {t.example_url && (
                      <li><a href={t.example_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-xs text-white/80"><IconExternal size={13} /> Exemple public</a></li>
                    )}
                    {t.evidence.map((e, j) => (
                      <li key={j} className="text-xs text-[var(--color-muted)]">
                        {e.url ? <a href={e.url} target="_blank" rel="noopener noreferrer" className="flex gap-2 underline decoration-white/20"><IconExternal size={13} className="mt-0.5 shrink-0" />{e.label}</a> : e.label}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </article>
          );
        })
      )}

      <p className="px-1 text-[11px] leading-relaxed text-[var(--color-muted)]">
        TikTok et Instagram ne proposent pas d&apos;API publique des tendances. FLASHBOT croise Google Trends, Wikipédia, Reddit, YouTube et une recherche web d&apos;articles récents. Chaque tendance indique ses preuves et sa fraîcheur.
      </p>

      <section className="card p-4">
        <p className="label mb-2">Vérifier à la source</p>
        <div className="grid grid-cols-2 gap-2">
          {MANUAL_TREND_LINKS.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost justify-start px-3 py-2.5 text-left text-xs">
              <IconExternal size={14} className="shrink-0" /> {l.name}
            </a>
          ))}
        </div>
      </section>

      {signals.length > 0 && (
        <details className="card p-4">
          <summary className="label cursor-pointer list-none">Signaux bruts ({signals.length}) ▾</summary>
          <ul className="mt-3 space-y-2">
            {signals.map((s, i) => (
              <li key={i} className="text-xs leading-relaxed">
                <span className="text-[var(--color-muted)]">{srcName(s.source)} · </span>
                {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/20">{s.label}</a> : s.label}
                {s.metric && <span className="text-[var(--color-muted)]"> — {s.metric}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
