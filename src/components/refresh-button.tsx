"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconRefresh } from "./icons";

export function RefreshButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  async function run() {
    setBusy(true);
    setSecs(0);
    setMsg(null);
    try {
      const r = await fetch("/api/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setMsg({ text: j.error ?? "Échec de l'actualisation", ok: false });
      else if (j.status === "success") setMsg({ text: "Données actualisées", ok: true });
      else setMsg({ text: `Actualisé avec ${j.errors?.length ?? 0} alerte(s) — voir Statut`, ok: j.status !== "error" });
      router.refresh();
    } catch {
      setMsg({ text: "Connexion perdue pendant l'actualisation", ok: false });
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 5000);
    }
  }

  return (
    <>
      <button onClick={run} disabled={busy} className="btn btn-ghost h-9 min-w-9 px-2.5 text-xs" aria-label="Actualiser maintenant" title="Actualiser maintenant">
        <IconRefresh size={17} className={busy ? "spin" : ""} />
        {busy && <span className="font-mono">{secs}s</span>}
      </button>
      {(busy || msg) && (
        <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-50 flex justify-center px-4">
          <div className={`fade-in rounded-full border px-4 py-2 text-xs font-medium backdrop-blur-xl ${msg && !msg.ok ? "border-red-500/40 bg-red-950/70 text-red-200" : "border-[var(--color-line)] bg-black/70 text-white/90"}`}>
            {busy ? "Collecte des sources et analyse IA… (1 à 3 min)" : msg?.text}
          </div>
        </div>
      )}
    </>
  );
}
