import { recentRuns, sourceStatuses } from "@/lib/queries";
import { aiConfigured } from "@/lib/ai";
import { dateTime, relTime, requestNow } from "@/lib/format";
import { LogoutButton } from "@/components/logout-button";

export const dynamic = "force-dynamic";

const RUN_LABEL: Record<string, [string, string]> = {
  success: ["Réussie", "#34d399"],
  partial: ["Partielle", "#fbbf24"],
  error: ["Échec", "#f87171"],
  running: ["En cours", "#38bdf8"],
};

export default async function StatusPage() {
  const [runs, sources] = await Promise.all([recentRuns(8), sourceStatuses()]);
  const ai = aiConfigured();
  const ok = sources.filter((s) => s.ok).length;
  const last = runs[0];
  const now = requestNow();
  return (
    <div className="space-y-4">
      <div>
        <p className="label">Système</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">Statut & synchronisation</h1>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="card p-3"><p className="label">Dernière synchro</p><p className="mt-1 text-sm font-bold">{last ? dateTime(last.finished_at ?? last.started_at) : "—"}</p><p className="text-[11px] text-[var(--color-muted)]">{last ? relTime(last.finished_at ?? last.started_at, now) : ""}</p></div>
        <div className="card p-3"><p className="label">Sources OK</p><p className="mt-1 text-sm font-bold">{ok} / {sources.length}</p></div>
        <div className="card p-3"><p className="label">IA Claude</p><p className={`mt-1 text-sm font-bold ${ai ? "text-emerald-400" : "text-amber-400"}`}>{ai ? "Active" : "Clé absente"}</p></div>
      </div>

      <section className="card p-4">
        <p className="label mb-3">Dernières actualisations</p>
        {runs.length === 0 && <p className="text-sm text-[var(--color-muted)]">Aucune pour l&apos;instant.</p>}
        <ul className="space-y-3">
          {runs.map((r) => {
            const [label, color] = RUN_LABEL[r.status] ?? [r.status, "#94a3b8"];
            const s = r.stats as Record<string, number>;
            return (
              <li key={r.id} className="border-b border-[var(--color-line)] pb-3 last:border-0 last:pb-0">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold">{dateTime(r.started_at)} <span className="text-xs font-normal text-[var(--color-muted)]">· {r.trigger === "cron" ? "auto" : "manuel"}</span></span>
                  <span className="chip" style={{ background: `${color}1f`, color }}>{label}</span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                  {[s.articles != null && `${s.articles} articles`, s.newArticles != null && `${s.newArticles} nouveaux`, s.newsItems != null && `${s.newsItems} actus`, s.trends != null && `${s.trends} tendances`, s.hooks != null && `${s.hooks} hooks`].filter(Boolean).join(" · ")}
                </p>
                {r.errors.length > 0 && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-[11px] text-amber-300">{r.errors.length} alerte(s)</summary>
                    <ul className="mt-1 space-y-1">{r.errors.map((e, i) => <li key={i} className="text-[11px] text-white/60"><b className="text-white/80">{e.source ?? e.part}</b> : {e.message}</li>)}</ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card p-4">
        <p className="label mb-3">Sources</p>
        <ul className="space-y-2">
          {sources.map((s) => (
            <li key={s.source_id} className="flex items-start justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-start gap-2">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${s.ok ? "bg-emerald-400" : "bg-red-500"}`} />
                <span className="min-w-0">
                  <span className="block font-semibold">{s.name}</span>
                  {!s.ok && s.last_error && <span className="block text-red-300/80">{s.last_error}</span>}
                </span>
              </span>
              <span className="shrink-0 text-right text-[var(--color-muted)]">{s.ok ? `${s.last_count} él.` : ""}<br />{relTime(s.ok ? s.last_ok_at : s.last_error_at, now)}</span>
            </li>
          ))}
        </ul>
      </section>
      <LogoutButton />
    </div>
  );
}
