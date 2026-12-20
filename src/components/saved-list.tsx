"use client";
import { useState } from "react";
import Link from "next/link";
import type { Favorite } from "@/lib/queries";
import { catStyle, dateTime } from "@/lib/format";
import { CopyButton } from "./copy-button";

const TABS = [
  { k: "news", label: "Actus" },
  { k: "trend", label: "Tendances" },
  { k: "hook", label: "Hooks" },
] as const;

export function SavedList({ initial }: { initial: Favorite[] }) {
  const [items, setItems] = useState(initial);
  const [tab, setTab] = useState<"news" | "trend" | "hook">("news");
  const shown = items.filter((f) => f.kind === tab);

  async function remove(id: string) {
    setItems((xs) => xs.filter((x) => x.id !== id));
    await fetch(`/api/favorites?id=${id}`, { method: "DELETE" });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[var(--color-surface-2)] p-1">
        {TABS.map((t) => (
          <button key={t.k} onClick={() => setTab(t.k)} className={`rounded-xl py-2 text-xs font-semibold ${tab === t.k ? "bg-white text-black" : "text-[var(--color-muted)]"}`}>
            {t.label} · {items.filter((f) => f.kind === t.k).length}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="py-10 text-center text-sm text-[var(--color-muted)]">Rien ici. Touchez l&apos;étoile ☆ sur une carte pour la sauvegarder.</p>}
      {shown.map((f) => {
        const p = f.payload as Record<string, string>;
        const text = f.kind === "news" ? p.title : f.kind === "trend" ? p.name : p.text;
        const sub = f.kind === "news" ? p.summary : f.kind === "trend" ? p.description : p.technique;
        return (
          <div key={f.id} className="card fade-in space-y-2 p-4">
            <div className="flex items-center justify-between text-[11px] text-[var(--color-muted)]">
              <span>{f.kind === "news" ? <span style={{ color: catStyle(p.category).color }}>{catStyle(p.category).label}</span> : f.kind === "trend" ? p.platform : "Hook"} · sauvegardé {dateTime(f.created_at)}</span>
              <button onClick={() => remove(f.id)} className="text-red-400/80">Retirer</button>
            </div>
            {f.kind === "news" && f.ref_id ? (
              <Link href={`/news/${f.ref_id}`} className="block font-semibold leading-snug">{text}</Link>
            ) : (
              <p className="font-semibold leading-snug">{f.kind === "hook" ? `« ${text} »` : text}</p>
            )}
            {sub && <p className="line-clamp-3 text-sm text-white/60">{sub}</p>}
            <CopyButton text={f.kind === "news" ? `${p.title}\n\n${p.summary}` : f.kind === "trend" ? `${p.name}\n${p.description}\n${p.adaptation ?? ""}` : p.text} />
          </div>
        );
      })}
    </div>
  );
}
