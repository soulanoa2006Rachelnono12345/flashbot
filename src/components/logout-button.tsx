"use client";
export function LogoutButton() {
  return (
    <button
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        // full reload on purpose: clears client-side cached pages
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/login";
      }}
      className="btn btn-ghost w-full py-3 text-sm text-red-300"
    >
      Se déconnecter
    </button>
  );
}
