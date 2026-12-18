"use client";

import { useState, type ReactNode } from "react";
import { Jersey } from "./jersey";
import { ExpandableStandings } from "./expandable-standings";

export type JerseyKey = "jaune" | "arc" | "bleu";
type Row = Parameters<typeof ExpandableStandings>[0]["rows"][number];

const TABS: { k: JerseyKey; label: string; sub: string; variant: "yellow" | "rainbow" | "blue"; theme: string; max: number }[] = [
  { k: "jaune", label: "Jaune", sub: "Monde + France", variant: "yellow", theme: "theme-yellow", max: 60 },
  { k: "arc", label: "Arc-en-ciel", sub: "Top 10 Monde", variant: "rainbow", theme: "theme-rainbow", max: 30 },
  { k: "bleu", label: "Bleu", sub: "Top 10 France", variant: "blue", theme: "theme-blue", max: 30 },
];

/** Classement : un bouton par maillot, un seul classement affiché à la fois (bascule instantanée). */
export function JerseyTabs({
  rows, meId, published, initial, help, empty, season,
}: {
  rows: Record<JerseyKey, Row[]>; meId: number; published: boolean; initial: JerseyKey; season: number;
  help: Record<JerseyKey, ReactNode>; empty?: ReactNode;
}) {
  const [active, setActive] = useState<JerseyKey>(initial);
  const tab = TABS.find((t) => t.k === active)!;
  const pick = (k: JerseyKey) => {
    setActive(k);
    try {
      const u = new URL(location.href);
      if (k === "jaune") u.searchParams.delete("maillot"); else u.searchParams.set("maillot", k);
      history.replaceState(history.state, "", u);
    } catch {}
  };
  const me = rows[active].find((r) => r.id === meId);
  return (
    <>
      <div className="jersey-tabs" role="tablist" aria-label="Maillot">
        {TABS.map((t) => (
          <button key={t.k} type="button" role="tab" aria-selected={t.k === active}
            className={`jersey-tab ${t.k} ${t.k === active ? "on" : ""}`} onClick={() => pick(t.k)}>
            <Jersey variant={t.variant} size={34} tilt={t.k === active ? -8 : 0} />
            <span className="jt-label">{t.label}</span>
            <span className="jt-sub">{t.sub}</span>
          </button>
        ))}
      </div>

      <section className={`game ${tab.theme} jersey-board`} role="tabpanel">
        {active === "arc" && <div className="rainbow-band" />}
        <div className="art">
          <div className="jb-head">
            <div>
              <div className="kicker">{tab.sub} · max {tab.max} pts {help[active]}</div>
              <h2>Maillot {tab.label}</h2>
            </div>
            {published && me && (
              <div className="jb-me">
                <span>Moi</span>
                <strong>{me.rank}<small>{me.rank === 1 ? "er" : "e"}</small></strong>
                <span>{me.pts} pt{me.pts > 1 ? "s" : ""}</span>
              </div>
            )}
          </div>
          <p className="jb-hint">Touche un joueur pour voir ses pronos.</p>
          {rows[active].length === 0 && empty ? empty : <ExpandableStandings key={active} rows={rows[active]} meId={meId} published={published}
            picks={{ season, cats: active === "jaune" ? ["monde", "france"] : active === "arc" ? ["monde"] : ["france"] }} />}
        </div>
      </section>
    </>
  );
}
