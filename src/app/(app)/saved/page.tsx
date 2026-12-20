import { favorites } from "@/lib/queries";
import { SavedList } from "@/components/saved-list";

export const dynamic = "force-dynamic";

export default async function SavedPage() {
  const favs = await favorites();
  return (
    <div className="space-y-4">
      <div>
        <p className="label">Ma bibliothèque</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">Favoris & idées</h1>
      </div>
      <SavedList initial={favs} />
    </div>
  );
}
