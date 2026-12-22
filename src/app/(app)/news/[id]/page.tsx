import Link from "next/link";
import { notFound } from "next/navigation";
import { favoriteRefs, newsItem } from "@/lib/queries";
import { aiConfigured } from "@/lib/ai";
import { catStyle, dateTime, relTime, requestNow } from "@/lib/format";
import { SafeImg } from "@/components/safe-img";
import { CategoryChip, FreshBadge, QuoteChips, StatusBadge, UrgentBadge } from "@/components/news-card";
import { FavButton } from "@/components/fav-button";
import { CopyButton } from "@/components/copy-button";
import { PrepPanel } from "@/components/prep-panel";
import { IconBack, IconExternal } from "@/components/icons";

export const dynamic = "force-dynamic";

function Section({ title, children, tone }: { title: string; children: React.ReactNode; tone?: string }) {
  return (
    <section className="card p-4">
      <p className="label mb-2.5" style={tone ? { color: tone } : undefined}>{title}</p>
      {children}
    </section>
  );
}

export default async function NewsDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, saved] = await Promise.all([newsItem(id), favoriteRefs()]);
  if (!item) notFound();
  const now = requestNow();
  const copySummary = `${item.title}\n\n${item.summary}${item.facts.length ? "\n\n" + item.facts.map((f) => `• ${f}`).join("\n") : ""}\n\nSources : ${item.sources.map((s) => s.name).join(", ")}`;

  return (
    <article className="tab-news space-y-4">
      <div className="flex items-center justify-between">
        <Link href="/news" className="btn btn-ghost h-9 px-3 text-xs"><IconBack size={16} /> Retour</Link>
        <FavButton kind="news" refId={item.id} initial={saved.includes(item.id)} />
      </div>

      {item.image_url && (
        <div className="overflow-hidden rounded-[20px] border border-[var(--color-line)]">
          <SafeImg src={item.image_url} label={catStyle(item.category).label} color={catStyle(item.category).color} eager className="aspect-video w-full" />
        </div>
      )}

      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {item.priority && <UrgentBadge />}
          <CategoryChip category={item.category} />
          <FreshBadge iso={item.latest_at ?? item.published_at} now={now} />
          <StatusBadge status={item.status} outlets={item.outlets} />
        </div>
        <h1 className="title-glow text-[25px] font-black leading-tight tracking-tight">{item.title}</h1>
        <p className="text-xs text-[var(--color-muted)]">
          Première publication {dateTime(item.published_at)}
          {item.latest_at && item.latest_at !== item.published_at && <> · dernière mise à jour {dateTime(item.latest_at)} ({relTime(item.latest_at, now)})</>}
          {" "}· {item.sources.length} source{item.sources.length > 1 ? "s" : ""}
        </p>
        <QuoteChips quotes={item.quotes} />
      </header>

      <Section title="L'essentiel">
        <p className="text-[15px] leading-relaxed text-white/90">{item.summary || "Résumé non fourni par la source : consultez les articles ci-dessous."}</p>
        <CopyButton text={copySummary} label="Copier le résumé" className="mt-3" />
      </Section>

      {item.facts.length > 0 && (
        <Section title="Faits rapportés par les sources" tone="#34d399">
          <ul className="space-y-2">
            {item.facts.map((f, i) => (
              <li key={i} className="flex gap-2.5 text-[15px] leading-relaxed"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />{f}</li>
            ))}
          </ul>
        </Section>
      )}

      {item.claims.length > 0 && (
        <Section title="Déclarations (attribuées, non vérifiées)" tone="#fbbf24">
          <ul className="space-y-3">
            {item.claims.map((c, i) => (
              <li key={i} className="border-l-2 border-amber-400/50 pl-3 text-[15px] leading-relaxed">
                <span className="font-semibold text-amber-200">{c.who}</span> : « {c.what} »
              </li>
            ))}
          </ul>
        </Section>
      )}

      {item.analysis && (
        <Section title="Analyse & contexte (interprétation)" tone="#a5b4fc">
          <p className="text-[15px] leading-relaxed text-white/80">{item.analysis}</p>
        </Section>
      )}

      {(item.why_video || item.angle) && (
        <section className="card space-y-3 border-[var(--accent)]/30 p-4">
          {item.why_video && (<div><p className="label mb-1 !text-[var(--accent)]">Pourquoi en faire une vidéo</p><p className="text-[15px] leading-relaxed">{item.why_video}</p></div>)}
          {item.angle && (<div><p className="label mb-1 !text-[var(--accent)]">Angle proposé</p><p className="text-[15px] leading-relaxed">{item.angle}</p></div>)}
        </section>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link href={`/hook?news=${item.id}`} className="btn py-4 text-[14px] font-bold" style={{ background: "linear-gradient(135deg,#ff9a3d,#ff6a00)", color: "#140800", boxShadow: "0 10px 30px -10px #ff7a1a" }}>
          ⚡ 5 hooks
        </Link>
        <Link href={`/create?news=${item.id}`} className="btn py-4 text-[14px] font-bold" style={{ background: "linear-gradient(135deg,#fff04d,#ffc400)", color: "#111", boxShadow: "0 10px 30px -10px #ffd60a" }}>
          🎬 Créer la vidéo
        </Link>
      </div>

      {aiConfigured() && <PrepPanel id={item.id} initial={item.prep} aiReady />}

      <Section title="Sources">
        <ul className="divide-y divide-[var(--color-line)]">
          {item.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{s.name}</span>
                  <span className="block text-[11px] text-[var(--color-muted)]">{dateTime(s.published_at)}</span>
                </span>
                <IconExternal size={16} className="shrink-0 text-[var(--color-muted)]" />
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </article>
  );
}
