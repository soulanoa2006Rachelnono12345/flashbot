"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { IconCreate, IconHook, IconNews } from "./icons";

const TABS = [
  { href: "/news", label: "NEWS", Icon: IconNews, cls: "tab-news", color: "var(--color-news)" },
  { href: "/hook", label: "HOOK", Icon: IconHook, cls: "tab-hook", color: "var(--color-hook)" },
  { href: "/create", label: "CRÉATION", Icon: IconCreate, cls: "tab-create", color: "var(--color-create)" },
];

/** Floating glass dock; a glowing pill slides under the active tab. */
export function BottomNav() {
  const path = usePathname();
  const idx = TABS.findIndex((t) => path.startsWith(t.href));
  const active = TABS[idx];
  useEffect(() => {
    document.body.classList.remove(...TABS.map((t) => t.cls));
    document.body.classList.add(active?.cls ?? "tab-news");
  }, [active]);
  return (
    <nav className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-40 bg-gradient-to-t from-[#040509] from-40% to-transparent px-4 pt-6">
      <div className="pointer-events-auto relative mx-auto mb-1 grid border border-white/10 max-w-md grid-cols-3 rounded-[26px] p-1.5 shadow-[0_24px_60px_-18px_rgba(0,0,0,.95)]" style={{ background: "rgba(7,8,13,.96)" }}>
        {idx >= 0 && (
          <span
            aria-hidden
            className="absolute bottom-1.5 left-1.5 top-1.5 rounded-[20px] transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
            style={{
              width: "calc((100% - 12px) / 3)",
              transform: `translateX(${idx * 100}%)`,
              background: `linear-gradient(180deg, color-mix(in oklab, ${active.color} 30%, transparent), color-mix(in oklab, ${active.color} 12%, transparent))`,
              boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${active.color} 45%, transparent), 0 0 28px -6px ${active.color}`,
            }}
          />
        )}
        {TABS.map(({ href, label, Icon, color }, i) => {
          const on = i === idx;
          return (
            <Link key={href} href={href} prefetch className="relative flex flex-col items-center gap-0.5 py-2" aria-current={on ? "page" : undefined}>
              <span className="transition-transform duration-300" style={{ color: on ? color : "#7d8296", transform: on ? "translateY(-1px) scale(1.08)" : "none", filter: on ? `drop-shadow(0 0 8px ${color})` : "none" }}>
                <Icon size={21} />
              </span>
              <span className="mono text-[9.5px] font-bold tracking-[0.18em]" style={{ color: on ? "#fff" : "#7d8296" }}>
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
