"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconRefresh } from "./icons";

type RunInfo = { id: string; status: string; errors: { part: string; source?: string; message: string }[]; stats: Record<string, number> };
type Props = {
  /** ISO date of the last run that produced data, or null. */
  lastGoodAt: string | null;
  /** Last run of any kind (to resume following it or avoid hammering after a failure). */
  last: { id: string; status: string; startedAt: string } | null;
};

const STALE_MS = 15 * 60e3; // auto-refresh when the feed is older than this
const RETRY_GAP_MS = 5 * 60e3; // never auto-start more often than this

export function RefreshButton({ lastGoodAt, last }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const [secs, setSecs] = useState(0);
  const [msg, setMsg] = useState<{ text: string; ok: boolean; sticky?: boolean } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const follow = useCallback(
    async (runId: string | null) => {
      const deadline = Date.now() + 6.5 * 60e3;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3000));
        try {
          const r = await fetch(runId ? `/api/status?run=${runId}` : "/api/status", { cache: "no-store" });
          if (!r.ok) continue;
          const j = await r.json();
          const run: RunInfo | undefined = runId ? j.run : j.runs?.[0];
          if (!run || run.status === "running") continue;
          return run;
        } catch {
          /* network hiccup: keep polling */
        }
      }
      return null;
    },
    [],
  );

  const finish = useCallback(
    (run: RunInfo | null) => {
      if (!run) setMsg({ text: "La mise à jour prend plus de temps que prévu : réessayez dans quelques minutes.", ok: false, sticky: true });
      else if (run.status === "error") {
        const e = run.errors.find((x) => !/ANTHROPIC_API_KEY/.test(x.message)) ?? run.errors[0];
        setMsg({ text: `Échec : ${e ? `${e.source ?? e.part} — ${e.message}` : "erreur inconnue"}`, ok: false, sticky: true });
      } else {
        const n = run.stats?.newsItems;
        setMsg({ text: n ? `${n} actualités à jour` : "Données à jour", ok: true });
      }
      router.refresh();
    },
    [router],
  );

  const run = useCallback(
    async (isAuto = false) => {
      setBusy(true);
      setAuto(isAuto);
      setSecs(0);
      setMsg(null);
      try {
        const r = await fetch("/api/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
        const j = await r.json().catch(() => ({}));
        if (r.status === 409) finish(await follow(null));
        else if (!r.ok) setMsg({ text: j.error ?? `Échec de l'actualisation (${r.status})`, ok: false, sticky: true });
        else finish(await follow(j.runId));
      } catch {
        setMsg({ text: "Pas de connexion. Réessayez quand le réseau revient.", ok: false, sticky: true });
      } finally {
        setBusy(false);
      }
    },
    [finish, follow],
  );

  const resume = useCallback(
    async (runId: string) => {
      setBusy(true);
      setAuto(true);
      const r = await follow(runId);
      setBusy(false);
      finish(r);
    },
    [follow, finish],
  );

  // On app open: resume a running refresh, or start one if the data is stale.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const now = Date.now();
    const lastStart = last ? new Date(last.startedAt).getTime() : 0;
    if (last?.status === "running" && now - lastStart < 6 * 60e3) {
      setTimeout(() => void resume(last.id), 0);
      return;
    }
    const stale = !lastGoodAt || now - new Date(lastGoodAt).getTime() > STALE_MS;
    if (stale && now - lastStart > RETRY_GAP_MS) {
      setTimeout(() => void run(true), 0);
    }
  }, [last, lastGoodAt, run, resume]);

  // While the app is open: pick up collections made by the scheduler, and refresh
  // when coming back to the app after a while.
  useEffect(() => {
    let known = lastGoodAt ? new Date(lastGoodAt).getTime() : 0;
    const check = async () => {
      if (document.visibilityState !== "visible" || busy) return;
      try {
        const r = await fetch("/api/status", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { runs?: { status: string; started_at: string; finished_at: string | null }[] };
        const good = j.runs?.find((x) => x.status === "success" || x.status === "partial");
        const t = good ? new Date(good.finished_at ?? good.started_at).getTime() : 0;
        if (t > known) {
          known = t;
          router.refresh();
        } else if (Date.now() - known > STALE_MS && !j.runs?.some((x) => x.status === "running")) {
          void run(true);
        }
      } catch {
        /* offline: try again later */
      }
    };
    const t = setInterval(check, 3 * 60e3);
    const onVis = () => document.visibilityState === "visible" && void check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [lastGoodAt, busy, router, run]);

  useEffect(() => {
    if (!msg || msg.sticky) return;
    const t = setTimeout(() => setMsg(null), 4000);
    return () => clearTimeout(t);
  }, [msg]);

  return (
    <>
      <button onClick={() => run(false)} disabled={busy} className="btn btn-ghost h-9 min-w-9 px-2.5 text-xs" aria-label="Actualiser maintenant" title="Actualiser maintenant">
        <IconRefresh size={17} className={busy ? "spin" : ""} />
        {busy && <span className="font-mono">{secs}s</span>}
      </button>
      {(busy || msg) && (
        <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-50 flex justify-center px-4">
          <div
            role="status"
            onClick={() => msg?.sticky && setMsg(null)}
            className={`fade-in max-w-md rounded-2xl border px-4 py-2.5 text-center text-xs font-medium leading-relaxed backdrop-blur-xl ${msg && !msg.ok ? "border-red-500/40 bg-red-950/85 text-red-100" : "border-[var(--color-line)] bg-black/80 text-white/90"}`}
          >
            {busy ? (auto ? "Mise à jour automatique du fil…" : "Collecte des sources en cours…") : msg?.text}
            {!busy && msg?.sticky && (
              <span className="mt-1 block text-[11px] opacity-80">
                <Link href="/status" className="underline">Voir le détail</Link> · toucher pour fermer
              </span>
            )}
          </div>
        </div>
      )}
    </>
  );
}
