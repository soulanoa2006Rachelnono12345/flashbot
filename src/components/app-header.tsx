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
    <header className="safe-top sticky top-0 z-40 border-b border-[var(--color-line)] bg-[#07080b]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-xl items-center gap-2 px-4">
        <Link href="/news" className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-[var(--accent)] text-[13px] font-black text-white shadow-[0_0_20px_-4px_var(--accent)] transition-colors">F</span>
          <span className="text-[15px] font-black tracking-[0.14em]">FLASHBOT</span>
        </Link>
        <Link href="/status" className="ml-1 flex min-w-0 items-center gap-1.5 rounded-full px-2 py-1 text-[11px] text-[var(--color-muted)]" aria-label="Statut des sources" title={when ? `Dernière actualisation : ${clock(when)}` : undefined}>
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} />
          <span className="truncate">{when ? `MAJ ${clock(when)}` : "jamais"}</span>
        </Link>
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <Link href="/search" className="grid h-9 w-9 place-items-center rounded-xl text-white/80" aria-label="Rechercher"><IconSearch size={19} /></Link>
          <Link href="/saved" className="grid h-9 w-9 place-items-center rounded-xl text-white/80" aria-label="Favoris"><IconBookmark size={19} /></Link>
          <RefreshButton lastGoodAt={when ?? null} last={last ? { id: last.id, status: last.status, startedAt: last.started_at } : null} />
        </div>
      </div>
    </header>
  );
}
