"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildPlan, fmtTime, type Rush } from "@/lib/edit-plan";
import { renderSupport, renderVideo, type RenderResult } from "@/lib/render-video";
import { IconChevron, IconDownload, IconMusic, IconPlus, IconRefresh, IconShare, IconX } from "./icons";

type Item = Rush & { file: File; url: string; readable: boolean };

const DRAFT_KEY = "flashbot.consigne";

const SUGGESTIONS = [
  "Vidéo de 30 secondes",
  "Montage dynamique",
  "Fondu entre les plans",
  "Zoom lent",
  "Barre de progression",
  "Musique douce",
  "Sans le son d'origine",
  "Couleurs vives",
  "Noir et blanc",
  "Texte de fin : Abonne-toi pour la suite ⚡",
  "Sous-titres : phrase 1 / phrase 2 / phrase 3",
  "Coupe le rush 1 de 0:02 à 0:08",
  "Commence par le rush 2",
];

function probe(file: File, url: string, kind: "video" | "audio"): Promise<number> {
  return new Promise((resolve) => {
    const el = document.createElement(kind);
    el.preload = "metadata";
    el.muted = true;
    const done = (d: number) => {
      clearTimeout(t);
      el.removeAttribute("src");
      resolve(Number.isFinite(d) && d > 0 ? d : 0);
    };
    const t = setTimeout(() => done(0), 12000);
    el.onloadedmetadata = () => {
      if (Number.isFinite(el.duration)) return done(el.duration);
      // Some recorded files report an unknown length until the end is reached.
      el.ontimeupdate = () => done(el.duration);
      el.currentTime = 1e9;
    };
    el.onerror = () => done(0);
    el.src = url;
  });
}

let seq = 0;

export function CreateStudio({ newsId, newsTitle, hook }: { newsId: string | null; newsTitle: string | null; hook: string | null }) {
  const [items, setItems] = useState<Item[]>([]);
  const [text, setText] = useState(hook ? `Accroche : « ${hook} »\n` : "");
  const [loading, setLoading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ ratio: 0, label: "" });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(RenderResult & { url: string }) | null>(null);
  const [unsupported, setUnsupported] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLElement>(null);

  // Restore the last instruction (unless a hook was just sent from the HOOK tab).
  useEffect(() => {
    setTimeout(() => {
      setUnsupported(renderSupport());
      if (!hook) {
        const d = localStorage.getItem(DRAFT_KEY);
        if (d) setText(d);
      }
    }, 0);
  }, [hook]);
  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, text);
  }, [text]);

  const usable = useMemo(() => items.filter((i) => i.readable), [items]);
  const plan = useMemo(() => buildPlan(text, usable), [text, usable]);
  const videoCount = usable.filter((i) => i.kind === "video").length;

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const list = [...files];
    setLoading((n) => n + list.length);
    for (const file of list) {
      const kind: "video" | "audio" = file.type.startsWith("audio") || /\.(mp3|m4a|aac|wav|ogg)$/i.test(file.name) ? "audio" : "video";
      const url = URL.createObjectURL(file);
      const duration = await probe(file, url, kind);
      const it: Item = { id: `r${++seq}`, name: file.name, kind, duration, file, url, readable: duration > 0 };
      setItems((prev) => [...prev, it]);
      setLoading((n) => n - 1);
    }
    if (input.current) input.current.value = "";
  }

  const remove = (id: string) =>
    setItems((prev) => {
      const it = prev.find((p) => p.id === id);
      if (it) URL.revokeObjectURL(it.url);
      return prev.filter((p) => p.id !== id);
    });
  const move = (id: string, d: -1 | 1) =>
    setItems((prev) => {
      const vids = prev.filter((p) => p.kind === "video");
      const i = vids.findIndex((p) => p.id === id);
      const j = i + d;
      if (i < 0 || j < 0 || j >= vids.length) return prev;
      [vids[i], vids[j]] = [vids[j], vids[i]];
      return [...vids, ...prev.filter((p) => p.kind === "audio")];
    });

  const addSuggestion = (s: string) => setText((t) => (t.trim() ? `${t.replace(/\s+$/, "")}\n${s}` : s));

  async function generate() {
    if (busy || !plan.clips.length) return;
    setError(null);
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
    setBusy(true);
    const ctl = new AbortController();
    abort.current = ctl;
    let lock: { release: () => Promise<void> } | null = null;
    const files = new Map(usable.map((i) => [i.id, i.file]));
    // Started synchronously in the tap so iOS allows sound and playback.
    const job = renderVideo(plan, files, (ratio, label) => setProgress({ ratio, label }), ctl.signal);
    try {
      lock = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").catch(() => null) ?? null;
      const r = await job;
      setResult({ ...r, url: URL.createObjectURL(r.blob) });
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(e instanceof Error ? e.message : "Erreur pendant le montage");
    } finally {
      void lock?.release().catch(() => undefined);
      setBusy(false);
      abort.current = null;
    }
  }

  async function share() {
    if (!result) return;
    const file = new File([result.blob], `flashbot-${Date.now()}.${result.ext}`, { type: result.mime });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "Vidéo FLASHBOT" }).catch(() => undefined);
    } else {
      const a = document.createElement("a");
      a.href = result.url;
      a.download = file.name;
      a.click();
    }
  }

  const videos = items.filter((i) => i.kind === "video");
  const audios = items.filter((i) => i.kind === "audio");

  return (
    <div className="tab-create space-y-6">
      <div>
        <p className="label label-dot" style={{ color: "var(--color-create)" }}>Studio · Création</p>
        <h1 className="title-glow mt-1.5 text-[28px] font-black leading-tight tracking-tight">Crée ta vidéo</h1>
        <p className="mt-1 text-[13px] text-[var(--color-muted)]">Ajoute tes rushs, écris ta consigne, appuie sur GENERATE.</p>
      </div>

      {/* Flow: NEWS → HOOK → MONTAGE */}
      <div className="glass flex items-center gap-1 rounded-2xl p-1.5 text-[11px]">
        {[
          { k: "01", t: "Actu", done: !!newsTitle, href: "/news" },
          { k: "02", t: "Accroche", done: !!hook || !!plan.hook, href: newsId ? `/hook?news=${newsId}` : "/hook" },
          { k: "03", t: "Montage", done: !!result, href: null },
        ].map((s, i) => (
          <div key={s.k} className="flex min-w-0 flex-1 items-center gap-1">
            {i > 0 && <span className="h-px w-3 shrink-0 bg-white/15" />}
            {s.href ? (
              <Link href={s.href} className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl px-2 py-1.5" style={{ background: s.done ? "rgba(255,214,10,.1)" : "transparent" }}>
                <span className="mono text-[10px]" style={{ color: s.done ? "#ffd60a" : "#6b7086" }}>{s.done ? "✓" : s.k}</span>
                <span className="truncate font-semibold text-white/80">{s.t}</span>
              </Link>
            ) : (
              <span className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xl px-2 py-1.5" style={{ background: "rgba(255,214,10,.16)", boxShadow: "inset 0 0 0 1px rgba(255,214,10,.4)" }}>
                <span className="mono text-[10px] text-[#ffd60a]">{s.done ? "✓" : s.k}</span>
                <span className="truncate font-bold text-white">{s.t}</span>
              </span>
            )}
          </div>
        ))}
      </div>

      {newsTitle && (
        <div className="card flex items-start gap-3 p-3.5">
          <span className="mt-0.5 text-lg">📰</span>
          <div className="min-w-0 flex-1">
            <p className="label">Sujet</p>
            <p className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug">{newsTitle}</p>
          </div>
          {newsId && <Link href={`/hook?news=${newsId}`} className="shrink-0 text-[11px] text-[var(--color-muted)] underline">Hooks</Link>}
        </div>
      )}

      {/* 01 — Rushes */}
      <section className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <p className="label"><span className="mono text-[#ffd60a]">01</span> Rushs vidéo</p>
          {videos.length > 0 && <p className="mono text-[10px] text-[var(--color-muted)]">{videos.length} rush{videos.length > 1 ? "s" : ""} · {fmtTime(videos.reduce((a, v) => a + v.duration, 0))}</p>}
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <button
            onClick={() => input.current?.click()}
            className="group relative grid aspect-[9/14] place-items-center overflow-hidden rounded-[20px] border border-dashed border-[#ffd60a]/50 bg-[#ffd60a]/[0.05] transition active:scale-[0.97]"
            aria-label="Ajouter des rushs"
          >
            <span className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_45%,rgba(255,214,10,.22),transparent_70%)]" />
            <span className="relative flex flex-col items-center gap-2">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#ffd60a] text-[#111] shadow-[0_0_30px_-4px_#ffd60a]">
                {loading > 0 ? <IconRefresh size={22} className="spin" /> : <IconPlus size={26} />}
              </span>
              <span className="mono text-[9.5px] font-bold tracking-[0.16em] text-[#ffd60a]">{loading > 0 ? "LECTURE…" : "AJOUTER"}</span>
            </span>
          </button>
          {videos.map((it, i) => (
            <div key={it.id} className="fade-in relative aspect-[9/14] overflow-hidden rounded-[20px] bg-[#0b0d14] ring-1 ring-white/10">
              {it.readable ? (
                <video src={`${it.url}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
              ) : (
                <div className="grid h-full place-items-center p-2 text-center text-[10px] text-rose-300">Format illisible par ce navigateur</div>
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70" />
              <span className="mono absolute left-2 top-2 rounded-md bg-[#ffd60a] px-1.5 py-0.5 text-[10px] font-black text-[#111]">{i + 1}</span>
              <button onClick={() => remove(it.id)} className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white/90 backdrop-blur" aria-label={`Retirer le rush ${i + 1}`}>
                <IconX size={14} />
              </button>
              <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between">
                <button onClick={() => move(it.id, -1)} disabled={i === 0} className="grid h-7 w-7 place-items-center rounded-full bg-black/60 disabled:opacity-0" aria-label="Avancer">
                  <IconChevron dir="left" size={14} />
                </button>
                <span className="mono text-[10px] font-semibold text-white/90">{fmtTime(it.duration)}</span>
                <button onClick={() => move(it.id, 1)} disabled={i === videos.length - 1} className="grid h-7 w-7 place-items-center rounded-full bg-black/60 disabled:opacity-0" aria-label="Reculer">
                  <IconChevron size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
        {audios.map((a) => (
          <div key={a.id} className="card flex items-center gap-3 px-3.5 py-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#ffd60a]/15 text-[#ffd60a]"><IconMusic size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold">{a.name}</span>
              <span className="mono text-[10px] text-[var(--color-muted)]">musique · {fmtTime(a.duration)}</span>
            </span>
            <button onClick={() => remove(a.id)} className="grid h-8 w-8 place-items-center rounded-full bg-white/5" aria-label="Retirer la musique"><IconX size={14} /></button>
          </div>
        ))}
        <input ref={input} type="file" accept="video/*,audio/*" multiple className="hidden" onChange={(e) => void add(e.target.files)} />
        <p className="text-[11px] leading-relaxed text-[var(--color-muted)]">Vidéos de ta pellicule (et un fichier audio si tu veux une musique). Elles restent sur ton téléphone : rien n&apos;est envoyé sur internet.</p>
      </section>

      {/* 02 — Instructions */}
      <section className="space-y-2.5">
        <p className="label"><span className="mono text-[#ffd60a]">02</span> Consigne de montage</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={5}
          className="field glass resize-none"
          placeholder={"Ex. : Accroche : « Ça vient de tomber »\nCoupe le rush 1 de 0:02 à 0:08, commence par le rush 2.\nVidéo de 30 secondes, fondu, musique douce."}
        />
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => addSuggestion(s)} className="chip shrink-0 bg-white/[0.04] py-1.5 text-white/75 transition active:scale-95">
              + {s.length > 28 ? `${s.slice(0, 26)}…` : s}
            </button>
          ))}
        </div>
      </section>

      {/* 03 — Plan */}
      {(videoCount > 0 || text.trim()) && (
        <section className="card space-y-2 p-4">
          <div className="flex items-baseline justify-between">
            <p className="label"><span className="mono text-[#ffd60a]">03</span> Plan de montage</p>
            {plan.clips.length > 0 && <p className="mono text-[11px] font-bold text-[#ffd60a]">{fmtTime(plan.total)}</p>}
          </div>
          <ul className="space-y-1">
            {plan.understood.map((u, i) => (
              <li key={i} className="flex gap-2 text-[13px] leading-snug text-white/85"><span className="text-[#ffd60a]">✓</span>{u}</li>
            ))}
            {plan.warnings.map((w, i) => (
              <li key={`w${i}`} className="flex gap-2 text-[12.5px] leading-snug text-amber-300"><span>!</span>{w}</li>
            ))}
            {plan.notUnderstood.map((n, i) => (
              <li key={`n${i}`} className="flex gap-2 text-[12.5px] leading-snug text-rose-300"><span>?</span>Pas compris : « {n} »</li>
            ))}
          </ul>
          {plan.clips.length > 0 && (
            <div className="flex h-2 overflow-hidden rounded-full bg-white/5">
              {plan.clips.map((c, i) => (
                <span key={i} className="h-full border-r border-black/60 last:border-0" style={{ width: `${((c.end - c.start) / c.speed / plan.total) * 100}%`, background: `hsl(${48 - i * 9} 100% ${58 - (i % 2) * 8}%)` }} title={c.label} />
              ))}
            </div>
          )}
        </section>
      )}

      {unsupported && <p className="card p-3.5 text-[13px] text-amber-300">{unsupported}</p>}

      {busy ? (
        <div className="card space-y-3 overflow-hidden p-4">
          <div className="scan absolute inset-x-0 top-0 h-px" />
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[13px] font-semibold">{progress.label || "Montage…"}</p>
            <p className="mono text-[20px] font-black text-[#ffd60a]">{Math.round(progress.ratio * 100)}%</p>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/5">
            <div className="h-full rounded-full bg-gradient-to-r from-[#ffb300] to-[#fff04d] shadow-[0_0_16px_#ffd60a]" style={{ width: `${Math.max(2, progress.ratio * 100)}%` }} />
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--color-muted)]">Le montage se fait en temps réel sur ton téléphone (≈ {fmtTime(plan.total)}). Garde l&apos;app ouverte et l&apos;écran allumé.</p>
          <button onClick={() => abort.current?.abort()} className="btn btn-ghost w-full py-2.5 text-[13px]">Annuler</button>
        </div>
      ) : (
        <button onClick={() => void generate()} disabled={!plan.clips.length || !!unsupported || loading > 0} className="btn btn-generate h-16 w-full rounded-[20px] text-[17px]">
          GENERATE <span className="text-xl">⚡</span>
        </button>
      )}

      {error && <p className="card p-3.5 text-center text-[13px] text-rose-300">{error}</p>}

      {result && (
        <section ref={resultRef} className="card fade-in scroll-mt-20 space-y-3 p-3">
          <p className="label label-dot px-1 pt-1" style={{ color: "#ffd60a" }}>Ta vidéo est prête</p>
          <video src={result.url} controls playsInline className="mx-auto max-h-[70vh] w-full rounded-2xl bg-black" style={{ aspectRatio: `${plan.width}/${plan.height}` }} />
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => void share()} className="btn btn-generate h-12 rounded-2xl text-[13px] !tracking-[0.06em]">
              <IconShare size={17} /> Enregistrer
            </button>
            <a href={result.url} download={`flashbot.${result.ext}`} className="btn btn-ghost h-12 rounded-2xl text-[13px]">
              <IconDownload size={17} /> Télécharger
            </a>
          </div>
          <p className="px-1 text-[11px] leading-relaxed text-[var(--color-muted)]">
            « Enregistrer » ouvre le menu de partage de l&apos;iPhone : choisis « Enregistrer la vidéo » pour la mettre dans Photos, ou envoie-la directement vers TikTok / Instagram. Format {result.ext.toUpperCase()}, {plan.width}×{plan.height}.
          </p>
        </section>
      )}
    </div>
  );
}
