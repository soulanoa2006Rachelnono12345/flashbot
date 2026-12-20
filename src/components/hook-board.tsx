"use client";
import { useState } from "react";
import Link from "next/link";
import type { Hook } from "@/lib/queries";
import { CopyButton } from "./copy-button";
import { FavButton } from "./fav-button";
import { IconRefresh, IconSpark } from "./icons";

const TONES = ["naturel", "punchy", "pédagogique", "humour", "sérieux"];

export function HookBoard({ initial, savedIds, aiReady }: { initial: Hook[]; savedIds: string[]; aiReady: boolean }) {
  const [hooks, setHooks] = useState(initial);
  const [tone, setTone] = useState(initial[0]?.tone ?? "naturel");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function regenerate() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/hooks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tone }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erreur");
      setHooks(j.hooks);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {TONES.map((t) => (
          <button key={t} onClick={() => setTone(t)} className={`chip border px-3 py-1.5 text-xs capitalize ${tone === t ? "border-[var(--color-hook)] bg-[var(--color-hook)]/15 text-white" : "border-[var(--color-line)] text-[var(--color-muted)]"}`}>
            {t}
          </button>
        ))}
      </div>

      {hooks.map((h, i) => (
        <article key={h.id} className="card fade-in p-4" style={{ animationDelay: `${i * 50}ms` }}>
          <div className="mb-3 flex items-center justify-between">
            <span className="chip bg-[var(--color-hook)]/15 capitalize text-[var(--color-hook)]">{h.technique}</span>
            <FavButton kind="hook" refId={h.id} initial={savedIds.includes(h.id)} />
          </div>
          <p className="text-[19px] font-semibold leading-snug tracking-tight">« {h.text} »</p>
          <div className="mt-4 flex items-center justify-between gap-3">
            {h.topic && h.news_item_id ? (
              <Link href={`/news/${h.news_item_id}`} className="min-w-0 truncate text-[11px] text-[var(--color-muted)] underline decoration-white/15">↳ {h.topic}</Link>
            ) : <span />}
            <CopyButton text={h.text} className="shrink-0" />
          </div>
        </article>
      ))}

      <button onClick={regenerate} disabled={busy || !aiReady} className="btn btn-accent w-full py-4 text-[15px]">
        {busy ? <IconRefresh size={18} className="spin" /> : <IconSpark size={18} />}
        {busy ? "Écriture en cours…" : "Générer 5 nouveaux hooks"}
      </button>
      {!aiReady && <p className="text-center text-xs text-[var(--color-muted)]">Nécessite la clé ANTHROPIC_API_KEY.</p>}
      {err && <p className="text-center text-xs text-red-400">{err}</p>}
    </div>
  );
}
