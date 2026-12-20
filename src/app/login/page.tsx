"use client";
import { useState } from "react";

export default function LoginPage() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="tab-news relative z-10 flex min-h-dvh items-center justify-center px-6">
      <form
        className="card fade-in w-full max-w-sm space-y-5 p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
          // full reload on purpose: drops any page cached while logged out
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          if (r.ok) window.location.href = "/news";
          else {
            setErr((await r.json().catch(() => ({}))).error ?? `Erreur serveur (${r.status}) : voir les logs Vercel`);
            setBusy(false);
          }
        }}
      >
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--color-news)] text-lg font-black shadow-[0_0_30px_-6px_var(--color-news)]">F</span>
          <div>
            <p className="text-lg font-black tracking-[0.18em]">FLASHBOT</p>
            <p className="text-xs text-[var(--color-muted)]">Accès privé</p>
          </div>
        </div>
        <input
          type="password"
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Mot de passe"
          className="w-full rounded-xl border border-[var(--color-line)] bg-black/40 px-4 py-3 text-base outline-none focus:border-[var(--color-news)]"
          autoFocus
        />
        {err && <p className="text-sm text-red-400">{err}</p>}
        <button disabled={busy || !pw} className="btn btn-accent w-full py-3">{busy ? "Connexion…" : "Entrer"}</button>
      </form>
    </main>
  );
}
