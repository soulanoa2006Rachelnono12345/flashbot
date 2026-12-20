import { favoriteRefs, latestHooks } from "@/lib/queries";
import { dateTime } from "@/lib/format";
import { HookBoard } from "@/components/hook-board";
import { Empty } from "@/components/empty";

export const dynamic = "force-dynamic";

export default async function HookPage() {
  const [hooks, saved] = await Promise.all([latestHooks(), favoriteRefs()]);
  return (
    <div className="tab-hook space-y-4">
      <div>
        <p className="label" style={{ color: "var(--color-hook)" }}>Les 3 premières secondes</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">5 accroches pour aujourd&apos;hui</h1>
        {hooks[0] && <p className="mt-1 text-xs text-[var(--color-muted)]">Générées {dateTime(hooks[0].created_at)} à partir des actus du jour</p>}
      </div>
      {hooks.length === 0 && (
        <Empty title="Aucune accroche pour l'instant">
          Choisissez un ton puis appuyez sur le bouton : 5 accroches sont écrites à partir des actualités du jour.
        </Empty>
      )}
      <HookBoard initial={hooks} savedIds={saved} />
    </div>
  );
}
