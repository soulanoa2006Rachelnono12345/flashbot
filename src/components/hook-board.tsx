"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Hook } from "@/lib/queries";
import { CopyButton } from "./copy-button";
import { FavButton } from "./fav-button";
import { IconCreate, IconRefresh } from "./icons";

const ANGLES: Record<string, { icon: string; label: string; help: string; color: string }> = {
  Choc: { icon: "💥", label: "Choc", help: "interpelle immédiatement", color: "#f43f5e" },
  "Curiosité": { icon: "🔍", label: "Curiosité", help: "donne envie de connaître la suite", color: "#38bdf8" },
  Controverse: { icon: "⚖️", label: "Controverse", help: "lance le débat", color: "#a78bfa" },
  Chiffre: { icon: "📊", label: "Chiffre", help: "une donnée ou un fait marquant", color: "#22c55e" },
  Urgence: { icon: "⏱️", label: "Urgence", help: "pourquoi en parler maintenant", color: "#fb923c" },
};

/** Five hooks (one per angle) for one news item; generated on arrival if none exist yet. */
export function HookBoard({ newsId, initial, savedIds }: { newsId: string; initial: Hook[]; savedIds: string[] }) {
  const [hooks, setHooks] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const asked = useRef(false);

  async function generate() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/hooks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ newsId }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erreur");
      setHooks(j.hooks);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (asked.current || initial.length > 0) return;
    asked.current = true;
    setTimeout(() => void generate(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on arrival
  }, []);

  const all = hooks.map((h, i) => `${i + 1}. ${h.text}`).join("\n");

  return (
    <div className="space-y-3">
      {busy && hooks.length === 0 && (
        <div className="card flex items-center justify-center gap-2 p-6 text-sm text-[var(--color-muted)]">
          <IconRefresh size={16} className="spin" /> Écriture des 5 accroches…
        </div>
      )}

      {hooks.map((h, i) => {
        const a = ANGLES[h.technique] ?? { icon: "•", label: h.technique, help: "", color: "var(--color-hook)" };
        return (
          <article key={h.id} className={`card fade-in overflow-hidden p-4 ${busy ? "opacity-50" : ""}`} style={{ animationDelay: `${i * 60}ms`, background: `radial-gradient(90% 70% at 100% 0%, ${a.color}1c, transparent 60%), rgba(10,12,19,.85)` }}>
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <span className="mono grid h-6 w-6 place-items-center rounded-lg bg-white/5 text-[11px] font-bold text-white/60">{String(i + 1).padStart(2, "0")}</span>
                <span className="chip font-bold" style={{ background: `${a.color}1f`, color: a.color }}>{a.icon} {a.label}</span>
                <span className="hidden text-[11px] text-[var(--color-muted)] min-[380px]:inline">{a.help}</span>
              </span>
              <FavButton kind="hook" refId={h.id} initial={savedIds.includes(h.id)} />
            </div>
            <p className="text-[18px] font-semibold leading-snug tracking-tight">« {h.text} »</p>
            <div className="mt-3 flex justify-end gap-2">
              <Link href={`/create?news=${newsId}&hook=${encodeURIComponent(h.text)}`} className="btn h-9 rounded-xl px-3 text-[12px] font-bold" style={{ background: "linear-gradient(135deg,#fff04d,#ffc400)", color: "#111" }}>
                <IconCreate size={15} /> Monter
              </Link>
              <CopyButton text={h.text} />
            </div>
          </article>
        );
      })}

      {err && <p className="text-center text-sm text-red-400">{err}</p>}

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button onClick={generate} disabled={busy} className="btn btn-accent py-3.5 text-[14px]">
          <IconRefresh size={17} className={busy ? "spin" : ""} /> {busy ? "Écriture…" : "Régénérer les 5"}
        </button>
        {hooks.length > 0 ? <CopyButton text={all} label="Copier les 5" className="justify-center py-3.5" /> : <span />}
      </div>
      <p className="px-1 text-center text-[10px] leading-relaxed text-[var(--color-muted)]">
        Les accroches reprennent uniquement les faits de l&apos;article (titre, contexte, nombre de médias, cours de marché liés). Relisez-les avant publication.
      </p>
    </div>
  );
}
