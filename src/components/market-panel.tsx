import type { Quote } from "@/lib/collect/market";
import { clock, pct, pctColor, price } from "@/lib/format";

const REGION_LABEL: Record<string, string> = { europe: "Europe", usa: "États-Unis", asie: "Asie" };

/** A quote is "live" when its price is recent; otherwise the market is closed and we show the last close time. */
const isLive = (q: Quote, now: number) => now - new Date(q.at).getTime() < 25 * 60e3;

function Tile({ q, now }: { q: Quote; now: number }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.025] px-2.5 py-2">
      <span className="absolute inset-x-0 bottom-0 h-[2px]" style={{ background: pctColor(q.changePct), opacity: 0.7, boxShadow: `0 0 10px ${pctColor(q.changePct)}` }} />
      <p className="truncate text-[11px] text-[var(--color-muted)]">{q.name}</p>
      <p className="font-mono text-[13px] font-semibold">{price(q.price, q.group === "indices" ? "" : q.currency)}</p>
      <p className="font-mono text-[12px] font-bold" style={{ color: pctColor(q.changePct) }}>
        {pct(q.changePct)}
        {q.group !== "crypto" && !isLive(q, now) && <span className="ml-1 font-sans text-[10px] font-normal text-[var(--color-muted)]">clôt. {clock(q.at)}</span>}
      </p>
    </div>
  );
}

export function MarketPanel({ snapshot, now }: { snapshot: { taken_at: string; quotes: Quote[] } | null; now: number }) {
  if (!snapshot || snapshot.quotes.length === 0) {
    return (
      <section className="card p-4 text-xs text-[var(--color-muted)]">
        Données de marché indisponibles pour l&apos;instant. Elles seront récupérées à la prochaine actualisation.
      </section>
    );
  }
  const q = snapshot.quotes;
  const indices = q.filter((x) => x.group === "indices");
  const crypto = q.filter((x) => x.group === "crypto");
  const movers = q.filter((x) => x.group === "actions").sort((a, b) => Math.abs(b.changePct ?? 0) - Math.abs(a.changePct ?? 0));
  const other = q.filter((x) => x.group === "matieres" || x.group === "devises");
  const regions = ["europe", "usa", "asie"].map((r) => {
    const list = indices.filter((x) => x.region === r);
    return { r, list, live: list.some((x) => isLive(x, now)) };
  });

  return (
    <section className="card space-y-3.5 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="label label-dot !text-[#22c55e]">Marchés · live</p>
        <p className="text-[10px] text-[var(--color-muted)]">relevé à {clock(snapshot.taken_at)}</p>
      </div>

      {regions.map(({ r, list, live }) =>
        list.length ? (
          <div key={r}>
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-white/70">
              <span className={`h-1.5 w-1.5 rounded-full ${live ? "animate-pulse bg-emerald-400" : "bg-zinc-500"}`} />
              {REGION_LABEL[r]} · {live ? "séance en cours" : "marché fermé"}
            </p>
            <div className="grid grid-cols-3 gap-1.5">{list.map((x) => <Tile key={x.symbol} q={x} now={now} />)}</div>
          </div>
        ) : null,
      )}

      {crypto.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-white/70">Cryptomonnaies · variation 24 h</p>
          <div className="grid grid-cols-3 gap-1.5">{crypto.map((x) => <Tile key={x.symbol} q={x} now={now} />)}</div>
        </div>
      )}

      {movers.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-white/70">Actions suivies · plus forts mouvements</p>
          <div className="grid grid-cols-3 gap-1.5">{movers.slice(0, 6).map((x) => <Tile key={x.symbol} q={x} now={now} />)}</div>
        </div>
      )}

      {other.length > 0 && (
        <div className="grid grid-cols-3 gap-1.5">{other.map((x) => <Tile key={x.symbol} q={x} now={now} />)}</div>
      )}

      <p className="text-[10px] leading-relaxed text-[var(--color-muted)]">
        Sources : Yahoo Finance (indices, actions, pétrole, or, EUR/USD) et CoinGecko (crypto). Cours différés de quelques minutes, variation par rapport à la clôture précédente. Les articles ci-dessous expliquent les mouvements.
      </p>
    </section>
  );
}
