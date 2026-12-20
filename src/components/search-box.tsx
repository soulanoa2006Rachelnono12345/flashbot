"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { NewsItem } from "@/lib/queries";
import { catStyle, shortDate } from "@/lib/format";
import { IconSearch } from "./icons";

export function SearchBox() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<NewsItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const results = q.trim().length < 2 ? null : res;
  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        setRes((await r.json()).results ?? []);
      } catch {}
      setBusy(false);
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  return (
    <div className="space-y-4">
      <label className="card flex items-center gap-3 px-4 py-3">
        <IconSearch size={18} className="text-[var(--color-muted)]" />
        <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Sujet, personnalité, entreprise…" className="w-full bg-transparent text-base outline-none placeholder:text-[var(--color-muted)]" enterKeyHint="search" />
      </label>
      {busy && results !== null && <p className="text-xs text-[var(--color-muted)]">Recherche…</p>}
      {results && results.length === 0 && <p className="py-8 text-center text-sm text-[var(--color-muted)]">Aucun résultat dans l&apos;historique.</p>}
      <div className="space-y-2">
        {results?.map((n) => (
          <Link key={n.id} href={`/news/${n.id}`} className="card block p-3.5">
            <p className="text-[11px] text-[var(--color-muted)]"><span style={{ color: catStyle(n.category).color }}>{catStyle(n.category).label}</span> · {shortDate(n.edition_date)}</p>
            <p className="mt-1 font-semibold leading-snug">{n.title}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
