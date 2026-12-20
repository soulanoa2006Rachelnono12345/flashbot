"use client";
import { useState } from "react";
import { IconCheck, IconCopy } from "./icons";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // iOS fallback
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  }
}

export function CopyButton({ text, label = "Copier", className = "" }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (await copyText(text)) {
          setDone(true);
          navigator.vibrate?.(10);
          setTimeout(() => setDone(false), 1500);
        }
      }}
      className={`btn btn-ghost px-3 py-2 text-xs ${done ? "text-emerald-400" : ""} ${className}`}
      aria-label={label}
    >
      {done ? <IconCheck size={16} /> : <IconCopy size={16} />}
      {done ? "Copié" : label}
    </button>
  );
}
