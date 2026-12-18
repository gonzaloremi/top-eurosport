"use client";

import { useState, type ReactNode } from "react";

/** Bascule Top 10 Monde / France (sans bande de maillot, pour ne pas confondre avec les classements maillots). */
export function FichePicks({ initial, monde, france }: { initial: "monde" | "france"; monde: ReactNode; france: ReactNode }) {
  const [cat, setCat] = useState(initial);
  return (
    <>
      <div className="jersey-tabs two cat-switch" role="tablist" aria-label="Top 10">
        {([["monde", "🌍 Monde", "Top 10", "arc"], ["france", "🇫🇷 France", "Top 10", "bleu"]] as const).map(
          ([k, label, sub, tone]) => (
            <button key={k} type="button" role="tab" aria-selected={cat === k}
              className={`jersey-tab tone-${tone} ${cat === k ? "on" : ""}`} onClick={() => setCat(k)}>
              <span className="jt-label">{label}</span>
              <span className="jt-sub">{sub}</span>
            </button>
          )
        )}
      </div>
      <div role="tabpanel">{cat === "monde" ? monde : france}</div>
    </>
  );
}

/** Places pas encore dévoilées : style « brouillon » des pronos, repliable, déplié par défaut. */
export function HiddenBlock({ from, to, children }: { from: number; to: number; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const n = to - from + 1;
  return (
    <>
      <li className="fp-toggle">
        <button type="button" className="draft-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "▴ Replier les places à dévoiler" : `▾ ${n} place${n > 1 ? "s" : ""} à dévoiler (${n > 1 ? `${from}–${to}` : from})`}
          {open && <span>dévoilées une par une avec le verdict Eurosport</span>}
        </button>
      </li>
      {open && children}
    </>
  );
}
