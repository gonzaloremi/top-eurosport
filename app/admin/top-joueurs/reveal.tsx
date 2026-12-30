"use client";
import { useState } from "react";
import type { CrowdRow } from "@/lib/crowd";
import type { Category } from "@/lib/season";

const flag = (c: string) => (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((x) => 0x1f1e6 + x.charCodeAt(0) - 65)) : "");
const ord = (n: number) => (n === 1 ? "1re" : `${n}e`);

export function CrowdReveal({ top, players }: { top: Record<Category, CrowdRow[]>; players: Record<Category, number> }) {
  // step = null : tout affiché ; sinon on montre les places > step (révélation de la 10e vers la 1re)
  const [step, setStep] = useState<number | null>(null);
  const next = () => setStep((s) => (s === null ? 10 : Math.max(0, s - 1)));
  const label = step === null ? "▶ Dévoiler place par place" : step === 10 ? "Révéler la 10e place" : step > 0 ? `Révéler la ${ord(step)} place` : "↺ Recommencer";
  const onClick = () => (step === 0 ? setStep(10) : next());

  const board = (c: Category) => {
    const rows = top[c];
    const max = rows[0]?.pts || 1;
    return (
      <section className={`game crowd ${c === "monde" ? "theme-rainbow" : "theme-blue"}`}>
        {c === "monde" ? <div className="rainbow-band" /> : <div className="crowd-fr-band" />}
        <div className="art" style={{ minHeight: 0 }}>
          <div className="crowd-head">
            <h2>{c === "monde" ? "Monde" : "France"}</h2>
            <span className="muted">{players[c]} joueurs</span>
          </div>
          <ol className="standings crowd-list">
            {rows.map((r, i) => {
              const rank = i + 1;
              const hidden = step !== null && rank <= step;
              return (
                <li key={r.name} className={hidden ? "crowd-hid" : "crowd-in"}>
                  <span className={`medal ${rank <= 3 ? `m${rank}` : ""}`}>{rank}</span>
                  {hidden ? (
                    <span className="crowd-who crowd-wait">À dévoiler</span>
                  ) : (
                    <span className="crowd-who">
                      <span className="crowd-name">{flag(r.country)} {r.name}</span>
                      <span className="crowd-sub">
                        {r.sport && `${r.sport} · `}{r.voters} joueur{r.voters > 1 ? "s" : ""}{r.firsts > 0 && ` · ${r.firsts} fois 1er`}
                      </span>
                      <span className="crowd-bar"><i style={{ width: `${(r.pts / max) * 100}%` }} /></span>
                    </span>
                  )}
                  <span className="score">{hidden ? "?" : r.pts}</span>
                </li>
              );
            })}
            {rows.length === 0 && <li className="muted">Aucun prono pour cette saison.</li>}
          </ol>
        </div>
      </section>
    );
  };

  return (
    <>
      <div className="row" style={{ gap: 8, margin: "0 0 18px", flexWrap: "wrap" }}>
        <button type="button" className="btn dark" onClick={onClick}>{label}</button>
        {step !== null && <button type="button" className="btn ghost" onClick={() => setStep(null)}>Tout afficher</button>}
      </div>
      {board("monde")}
      {board("france")}
    </>
  );
}
