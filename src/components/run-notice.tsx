import Link from "next/link";
import { runById, runSummary } from "@/lib/queries";
import { dateTime } from "@/lib/format";

/** Explains an empty tab: collection in progress, or what went wrong last time. */
export async function RunNotice({ part }: { part: "news" | "trends" | "hooks" }) {
  const { last } = await runSummary();
  if (!last) {
    return <p>La première collecte démarre automatiquement à l&apos;ouverture de l&apos;app. Les résultats s&apos;affichent ici dès qu&apos;elle est terminée (1 à 3 minutes).</p>;
  }
  if (last.status === "running") {
    return <p>Collecte en cours depuis {dateTime(last.started_at)}… Les résultats apparaîtront ici automatiquement.</p>;
  }
  const full = await runById(last.id);
  const errs = (full?.errors ?? []).filter((e) => e.part === part || e.part === "run").slice(0, 4);
  return (
    <div className="space-y-2">
      <p>Dernière collecte : {dateTime(last.finished_at ?? last.started_at)} ({last.status === "error" ? "échec" : last.status === "partial" ? "partielle" : "terminée"}).</p>
      {errs.length > 0 && (
        <ul className="space-y-1 text-left text-xs text-red-300/90">
          {errs.map((e, i) => <li key={i}>• {e.source ? `${e.source} : ` : ""}{e.message.slice(0, 200)}</li>)}
        </ul>
      )}
      <p>Une nouvelle tentative a lieu automatiquement. <Link href="/status" className="underline">Voir l&apos;état des sources</Link></p>
    </div>
  );
}
