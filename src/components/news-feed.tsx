"use client";
import { useMemo, useState } from "react";
import type { NewsItem } from "@/lib/queries";
import { catStyle } from "@/lib/format";
import { NewsCard } from "./news-card";

export function NewsFeed({ items, savedIds, now }: { items: NewsItem[]; savedIds: string[]; now: number }) {
  const [cat, setCat] = useState<string | null>(null);
  const saved = useMemo(() => new Set(savedIds), [savedIds]);
  const cats = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);
  const shown = cat ? items.filter((i) => i.category === cat) : items;
  return (
    <>
      {cats.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-4 flex gap-2 overflow-x-auto px-4">
          <button onClick={() => setCat(null)} className={`chip border px-3 py-1.5 text-xs ${!cat ? "border-[var(--accent)] bg-[var(--accent)]/15 text-white" : "border-[var(--color-line)] text-[var(--color-muted)]"}`}>
            Tout · {items.length}
          </button>
          {cats.map((c) => {
            const s = catStyle(c);
            const on = cat === c;
            return (
              <button key={c} onClick={() => setCat(on ? null : c)} className="chip border px-3 py-1.5 text-xs" style={{ borderColor: on ? s.color : "var(--color-line)", background: on ? `${s.color}22` : "transparent", color: on ? s.color : "var(--color-muted)" }}>
                {s.label}
              </button>
            );
          })}
        </div>
      )}
      <div className="space-y-4">
        {shown.map((item, i) => (
          <NewsCard key={item.id} item={item} saved={saved.has(item.id)} index={i} now={now} />
        ))}
      </div>
    </>
  );
}
