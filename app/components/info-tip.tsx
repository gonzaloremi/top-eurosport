"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Petit « i » qui déplie une bulle d'explication depuis le bouton (tactile compris). */
export function InfoTip({ children, label = "Explication" }: { children: React.ReactNode; label?: string; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; arrow: number; above: boolean } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    if (!open || !btn.current || !pop.current) return;
    const place = () => {
      const r = btn.current!.getBoundingClientRect();
      const w = pop.current!.offsetWidth, h = pop.current!.offsetHeight;
      const vw = window.innerWidth, vh = window.innerHeight, m = 12;
      const cx = r.left + r.width / 2;
      const left = Math.min(Math.max(cx - 28, m), vw - w - m);
      const above = r.bottom + 10 + h > vh - m && r.top - 10 - h > m;
      const top = above ? r.top - 10 - h : r.bottom + 10;
      setPos({ top, left, arrow: Math.min(Math.max(cx - left, 16), w - 16), above });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (btn.current?.contains(e.target as Node) || pop.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    const onScroll = () => setOpen(false);
    document.addEventListener("pointerdown", close);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", close);
      window.removeEventListener("scroll", onScroll);
    };
  }, [open]);

  return (
    <span className="info-tip">
      <button
        ref={btn}
        type="button"
        className="info-btn"
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          setPos(null);
          setOpen((o) => !o);
        }}
      >
        i
      </button>
      {open && (
        <span
          ref={pop}
          className={`info-pop ${pos ? "shown" : ""} ${pos?.above ? "above" : ""}`}
          role="tooltip"
          style={
            pos
              ? ({ top: pos.top, left: pos.left, "--arrow": `${pos.arrow}px` } as React.CSSProperties)
              : { top: -9999, left: 0 }
          }
        >
          {children}
        </span>
      )}
    </span>
  );
}
