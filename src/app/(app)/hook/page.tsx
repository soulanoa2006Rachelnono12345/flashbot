import { favoriteRefs, latestHooks } from "@/lib/queries";
import { aiConfigured } from "@/lib/ai";
import { dateTime } from "@/lib/format";
import { HookBoard } from "@/components/hook-board";
import { Empty } from "@/components/empty";

export const dynamic = "force-dynamic";

export default async function HookPage() {
  const [hooks, saved] = await Promise.all([latestHooks(), favoriteRefs()]);
  const ai = aiConfigured();
  return (
    <div className="tab-hook space-y-4">
      <div>
        <p className="label" style={{ color: "var(--color-hook)" }}>Les 3 premières secondes</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">5 accroches pour aujourd&apos;hui</h1>
        {hooks[0] && <p className="mt-1 text-xs text-[var(--color-muted)]">Générées {dateTime(hooks[0].created_at)} à partir des actus du jour</p>}
      </div>
      {hooks.length === 0 && (
        <Empty title="Aucune accroche pour l'instant">
          {ai ? "Les hooks sont générés à partir des actualités. Lancez une actualisation ou appuyez sur le bouton ci-dessous." : "La génération d'accroches nécessite la clé ANTHROPIC_API_KEY (voir le guide d'installation)."}
        </Empty>
      )}
      <HookBoard initial={hooks} savedIds={saved} aiReady={ai} />
    </div>
  );
}
