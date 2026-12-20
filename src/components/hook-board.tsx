"use client";
import { useState } from "react";
import Link from "next/link";
import type { Hook } from "@/lib/queries";
import { CopyButton } from "./copy-button";
import { FavButton } from "./fav-button";
import { IconRefresh, IconSpark } from "./icons";

const TONES = [
  { id: "pertinence", label: "🎯 Pertinence" },
  { id: "choc", label: "⚡ Choc" },
  { id: "humour", label: "😄 Humour" },
];

export type HookArticle = { id: string; title: string; category: string };

export function HookBoard({ initial, savedIds, articles, initialArticle }: { initial: Hook[]; savedIds: string[]; articles: HookArticle[]; initialArticle: string | null }) {
  const [hooks, setHooks] = useState(initial);
  const [tone, setTone] = useState(TONES.some((t) => t.id === initial[0]?.tone) ? initial[0].tone! : "pertinence");
  const [article, setArticle] = useState<string | null>(initialArticle);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function regenerate() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/hooks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tone, newsId: article }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erreur");
      setHooks(j.hooks);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  const option = (id: string | null, title: string, sub: string) => {
    const on = article === id;
    return (
      <button
        key={id ?? "all"}
        type="button"
        onClick={() => setArticle(id)}
        aria-pressed={on}
        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${on ? "border-[var(--color-hook)] bg-[var(--color-hook)]/10" : "border-[var(--color-line)] bg-black/20"}`}
      >
        <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-[var(--color-hook)]" : "border-white/30"}`}>
          {on && <span className="h-2 w-2 rounded-full bg-[var(--color-hook)]" />}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 text-[13px] font-semibold leading-snug">{title}</span>
          <span className="text-[11px] text-[var(--color-muted)] first-letter:uppercase">{sub}</span>
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <section className="card space-y-2 p-3.5">
        <p className="label">1 · Sur quel article ?</p>
        <div className="max-h-72 space-y-2 overflow-y-auto">
          {option(null, "Les actus du jour (mélange)", "5 sujets différents")}
          {articles.map((a) => option(a.id, a.title, a.category ? `⭐ ${a.category.charAt(0).toUpperCase()}${a.category.slice(1)}` : "⭐ Favori"))}
        </div>
        {articles.length === 0 && (
          <p className="text-[12px] leading-relaxed text-[var(--color-muted)]">
            Astuce : touchez ⭐ sur une actu dans <Link href="/news" className="underline">NEWS</Link> pour qu&apos;elle apparaisse ici.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <p className="label px-1">2 · Quel ton ?</p>
        <div className="grid grid-cols-3 gap-2">
          {TONES.map((t) => (
            <button key={t.id} onClick={() => setTone(t.id)} className={`rounded-xl border px-2 py-2.5 text-sm font-semibold ${tone === t.id ? "border-[var(--color-hook)] bg-[var(--color-hook)]/15 text-white" : "border-[var(--color-line)] text-[var(--color-muted)]"}`}>
              {t.label}
            </button>
          ))}
        </div>
      </section>

      <button onClick={regenerate} disabled={busy} className="btn btn-accent w-full py-4 text-[15px]">
        {busy ? <IconRefresh size={18} className="spin" /> : <IconSpark size={18} />}
        {busy ? "Écriture en cours…" : "Générer 5 hooks"}
      </button>
      {err && <p className="text-center text-sm text-red-400">{err}</p>}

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
    </div>
  );
}
