"use client";

import { useEffect, useRef, useState } from "react";

/** Petit « i » qui ouvre une bulle d'explication au clic (tactile compris). */
export function InfoTip({ children, label = "Explication", align = "left" }: { children: React.ReactNode; label?: string; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <span className="info-tip" ref={ref}>
      <button type="button" className="info-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        i
      </button>
      {open && (
        <span className={`info-pop ${align}`} role="tooltip">
          {children}
        </span>
      )}
    </span>
  );
}
