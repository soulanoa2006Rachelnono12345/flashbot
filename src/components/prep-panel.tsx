"use client";
import { useState } from "react";
import type { VideoPrep } from "@/lib/ai";
import { CopyButton } from "./copy-button";
import { IconFilm, IconRefresh } from "./icons";

function Block({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-[var(--color-line)] bg-black/30 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="label">{title}</p>
        <CopyButton text={text} label="Copier" className="!px-2 !py-1" />
      </div>
      {children ?? <p className="whitespace-pre-line text-[15px] leading-relaxed text-white/90">{text}</p>}
    </div>
  );
}

export function PrepPanel({ id, initial, aiReady }: { id: string; initial: VideoPrep | null; aiReady: boolean }) {
  const [prep, setPrep] = useState<VideoPrep | null>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run(force = false) {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(`/api/news/${id}/prepare`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ force }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erreur");
      setPrep(j.prep);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  if (!prep) {
    return (
      <div className="space-y-2">
        <button onClick={() => run()} disabled={busy || !aiReady} className="btn btn-accent w-full py-4 text-[15px]">
          {busy ? <IconRefresh size={18} className="spin" /> : <IconFilm size={18} />}
          {busy ? "Préparation en cours… (≈ 30 s)" : "Préparer ma vidéo"}
        </button>
        {!aiReady && <p className="text-center text-xs text-[var(--color-muted)]">Nécessite la clé ANTHROPIC_API_KEY.</p>}
        {err && <p className="text-center text-xs text-red-400">{err}</p>}
      </div>
    );
  }

  const full = `HOOK\n${prep.hook}\n\nSCRIPT\n${prep.script}\n\nQUESTION\n${prep.question}`;
  return (
    <section className="fade-in space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-black"><IconFilm size={20} className="text-[var(--accent)]" /> Ma vidéo</h2>
        <button onClick={() => run(true)} disabled={busy} className="btn btn-ghost px-3 py-1.5 text-xs">
          <IconRefresh size={14} className={busy ? "spin" : ""} /> Autre version
        </button>
      </div>
      <Block title="Angle" text={prep.angle} />
      <Block title="Accroche" text={prep.hook} />
      <Block title="Résumé" text={prep.summary} />
      <Block title="3 points à développer" text={prep.key_points.map((p, i) => `${i + 1}. ${p}`).join("\n")}>
        <ol className="space-y-2">
          {prep.key_points.map((p, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--accent)]/20 font-mono text-xs font-bold text-[var(--accent)]">{i + 1}</span>
              <span>{p}</span>
            </li>
          ))}
        </ol>
      </Block>
      <Block title="Question aux spectateurs" text={prep.question} />
      <Block title="Conclusion" text={prep.conclusion} />
      <Block title="Script complet (45-60 s)" text={prep.script} />
      {prep.to_verify.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <p className="label mb-2 !text-amber-300">À vérifier avant de publier</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber-100/90">{prep.to_verify.map((v, i) => <li key={i}>{v}</li>)}</ul>
        </div>
      )}
      <CopyButton text={full} label="Copier hook + script + question" className="w-full !py-3 !text-sm" />
    </section>
  );
}
