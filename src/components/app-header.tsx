import Link from "next/link";
import { runSummary } from "@/lib/queries";
import { clock } from "@/lib/format";
import { RefreshButton } from "./refresh-button";
import { IconBookmark, IconSearch } from "./icons";

export async function AppHeader() {
  const { last, lastGood } = await runSummary().catch(() => ({ last: null, lastGood: null }));
  const dot = !last ? "bg-zinc-500" : last.status === "success" ? "bg-emerald-400" : last.status === "running" ? "bg-sky-400 animate-pulse" : last.status === "partial" ? "bg-amber-400" : "bg-red-500";
  const when = lastGood?.finished_at ?? lastGood?.started_at;
  return (
    <header className="safe-top sticky top-0 z-40">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 border-b border-white/[0.08] bg-[#05060b]/[0.97] px-4 sm:rounded-b-2xl">
        <Link href="/news" className="flex items-center gap-2.5">
          <span className="relative grid h-8 w-8 place-items-center">
            <span className="absolute inset-0 rounded-[10px] bg-[conic-gradient(from_180deg,var(--accent),var(--accent-2),var(--accent))] opacity-90 blur-[6px]" />
            <span className="relative grid h-8 w-8 place-items-center rounded-[10px] bg-[conic-gradient(from_200deg,var(--accent),var(--accent-2),var(--accent))] p-[1.5px]">
              <span className="grid h-full w-full place-items-center rounded-[9px] bg-[#06070c] text-[15px] font-black" style={{ color: "var(--accent)" }}>⚡</span>
            </span>
          </span>
          <span className="text-[15px] font-black tracking-[0.2em]">FLASH<span style={{ color: "var(--accent)" }}>BOT</span></span>
        </Link>
        <Link href="/status" className="mono ml-1 flex min-w-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] tracking-wider text-[var(--color-muted)]" aria-label="Statut des sources" title={when ? `Dernière actualisation : ${clock(when)}` : undefined}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
          <span className="truncate">{when ? clock(when) : "—"}</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Link href="/search" className="grid h-9 w-9 place-items-center rounded-xl text-white/75 transition hover:bg-white/5" aria-label="Rechercher"><IconSearch size={18} /></Link>
          <Link href="/saved" className="grid h-9 w-9 place-items-center rounded-xl text-white/75 transition hover:bg-white/5" aria-label="Favoris"><IconBookmark size={18} /></Link>
          <RefreshButton lastGoodAt={when ?? null} last={last ? { id: last.id, status: last.status, startedAt: last.started_at } : null} />
        </div>
      </div>
    </header>
  );
}
