import { SearchBox } from "@/components/search-box";

export default function SearchPage() {
  return (
    <div className="space-y-4">
      <div>
        <p className="label">Historique</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight">Rechercher</h1>
      </div>
      <SearchBox />
    </div>
  );
}
