"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { IconHook, IconNews, IconTrend } from "./icons";

const TABS = [
  { href: "/news", label: "NEWS", Icon: IconNews, cls: "tab-news", color: "var(--color-news)" },
  { href: "/trend", label: "TREND", Icon: IconTrend, cls: "tab-trend", color: "var(--color-trend)" },
  { href: "/hook", label: "HOOK", Icon: IconHook, cls: "tab-hook", color: "var(--color-hook)" },
];

export function BottomNav() {
  const path = usePathname();
  const active = TABS.find((t) => path.startsWith(t.href));
  useEffect(() => {
    document.body.classList.remove("tab-news", "tab-trend", "tab-hook");
    document.body.classList.add(active?.cls ?? "tab-news");
  }, [active]);
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[var(--color-line)] bg-[#07080b]/85 backdrop-blur-xl">
      <div className="mx-auto grid max-w-xl grid-cols-3 px-4 pt-2">
        {TABS.map(({ href, label, Icon, color }) => {
          const on = active?.href === href;
          return (
            <Link key={href} href={href} prefetch className="flex flex-col items-center gap-1 py-1.5" aria-current={on ? "page" : undefined}>
              <span
                className="grid h-9 w-14 place-items-center rounded-full transition-all duration-300"
                style={{ background: on ? `color-mix(in oklab, ${color} 22%, transparent)` : "transparent", color: on ? color : "#8b90a0" }}
              >
                <Icon size={21} />
              </span>
              <span className="text-[10px] font-bold tracking-[0.16em]" style={{ color: on ? color : "#8b90a0" }}>
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
