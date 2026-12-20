"use client";
import { useState } from "react";

/** External press images often block hotlinking: fall back to a styled placeholder. */
export function SafeImg({ src, label, color, className = "", eager }: { src: string; label: string; color: string; className?: string; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`grid place-items-center ${className}`} style={{ background: `radial-gradient(120% 120% at 0% 0%, ${color}40, transparent 60%), #0f1116` }}>
        <span className="text-3xl font-black uppercase tracking-[0.2em] opacity-20" style={{ color }}>{label}</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading={eager ? "eager" : "lazy"} referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}
