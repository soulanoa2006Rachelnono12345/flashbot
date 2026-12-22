"use client";
import { useMemo, useState } from "react";
import type { NewsItem } from "@/lib/queries";
import { CATEGORY_ORDER, catStyle } from "@/lib/format";
import { NewsCard } from "./news-card";

/** The four categories as tabs; each has its own ranked list. */
export function NewsFeed({ items, savedIds, now, initialCat, market }: { items: NewsItem[]; savedIds: string[]; now: number; initialCat: string; market: React.ReactNode }) {
  const [cat, setCat] = useState(initialCat);
  const saved = useMemo(() => new Set(savedIds), [savedIds]);
  const byCat = useMemo(() => Object.fromEntries(CATEGORY_ORDER.map((c) => [c, items.filter((i) => i.category === c).sort((a, b) => a.rank - b.rank)])), [items]);
  const shown = byCat[cat] ?? [];

  const choose = (c: string) => {
    setCat(c);
    window.history.replaceState(null, "", c === CATEGORY_ORDER[0] ? "/news" : `/news?cat=${c}`);
  };

  return (
    <>
      <div className="sticky top-[calc(env(safe-area-inset-top)+60px)] z-30 mb-4">
        <div className="glass grid grid-cols-4 gap-1 rounded-[20px] p-1">
          {CATEGORY_ORDER.map((c) => {
            const s = catStyle(c);
            const on = c === cat;
            const n = byCat[c]?.length ?? 0;
            const urgent = byCat[c]?.some((i) => i.priority);
            return (
              <button
                key={c}
                onClick={() => choose(c)}
                aria-pressed={on}
                className="relative flex flex-col items-center gap-0.5 rounded-2xl px-1 py-2 transition-all duration-300"
                style={{
                  background: on ? `linear-gradient(180deg, ${s.color}38, ${s.color}12)` : "transparent",
                  boxShadow: on ? `inset 0 0 0 1px ${s.color}70, 0 0 24px -8px ${s.color}` : "none",
                }}
              >
                {urgent && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />}
                <span className="text-base leading-none" style={{ filter: on ? "none" : "grayscale(.6) opacity(.75)" }}>{s.icon}</span>
                <span className="text-center text-[10.5px] font-bold leading-tight" style={{ color: on ? "#fff" : "var(--color-muted)" }}>
                  {c === "politique-fr" ? "Politique FR" : s.label}
                </span>
                <span className="font-mono text-[10px]" style={{ color: on ? s.color : "#5b6070" }}>{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {cat === "finances" && <div className="mb-4">{market}</div>}

      {shown.length === 0 ? (
        <div className="card p-6 text-center text-sm text-[var(--color-muted)]">
          Pas d&apos;actualité majeure dans cette catégorie pour l&apos;instant. Flashbot préfère ne rien afficher plutôt que des sujets secondaires.
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((item, i) => (
            <NewsCard key={item.id} item={item} saved={saved.has(item.id)} index={i} now={now} big={i === 0} />
          ))}
        </div>
      )}
    </>
  );
}
