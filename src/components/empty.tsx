import Link from "next/link";

export function Empty({ title, children, cta }: { title: string; children?: React.ReactNode; cta?: { href: string; label: string } }) {
  return (
    <div className="card fade-in flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="h-10 w-10 rounded-full border border-[var(--accent)]/40 bg-[var(--accent)]/10" />
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="text-sm leading-relaxed text-[var(--color-muted)]">{children}</div>}
      {cta && <Link href={cta.href} className="btn btn-ghost mt-2 px-4 py-2 text-sm">{cta.label}</Link>}
    </div>
  );
}
