"use client";

import { useState, type ReactNode } from "react";
import { Jersey } from "./jersey";

/** Fiche joueur : bascule entre ses pronos Monde (arc-en-ciel) et France (bleu). */
export function FichePicks({ initial, monde, france }: { initial: "monde" | "france"; monde: ReactNode; france: ReactNode }) {
  const [cat, setCat] = useState(initial);
  return (
    <>
      <div className="jersey-tabs two" role="tablist" aria-label="Top 10">
        {([["monde", "Arc-en-ciel", "Top 10 Monde", "rainbow", "arc"], ["france", "Bleu", "Top 10 France", "blue", "bleu"]] as const).map(
          ([k, label, sub, variant, tone]) => (
            <button key={k} type="button" role="tab" aria-selected={cat === k}
              className={`jersey-tab tone-${tone} ${cat === k ? "on" : ""}`} onClick={() => setCat(k)}>
              <Jersey variant={variant} size={30} tilt={cat === k ? -8 : 0} />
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
