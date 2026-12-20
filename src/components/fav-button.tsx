"use client";
import { useState } from "react";
import { IconStar } from "./icons";

export function FavButton({ kind, refId, initial, className = "" }: { kind: "news" | "trend" | "hook"; refId: string; initial: boolean; className?: string }) {
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? "Retirer des favoris" : "Ajouter aux favoris"}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        setBusy(true);
        setSaved((s) => !s);
        try {
          const r = await fetch("/api/favorites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, refId }) });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error);
          setSaved(j.saved);
        } catch {
          setSaved((s) => !s);
        } finally {
          setBusy(false);
        }
      }}
      className={`grid h-9 w-9 place-items-center rounded-full border border-[var(--color-line)] bg-black/40 backdrop-blur transition ${saved ? "text-yellow-300" : "text-white/70"} ${className}`}
    >
      <IconStar size={17} filled={saved} />
    </button>
  );
}
