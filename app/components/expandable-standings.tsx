"use client";

import { useState } from "react";

type Row = { rank: number; id: number; name: string; pts: number };
const LIMIT = 10;

/** Classement direct : 10 premiers, « Voir tout » au-delà (ma ligne reste toujours visible). */
export function ExpandableStandings({ rows, meId, published }: { rows: Row[]; meId: number; published: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, LIMIT);
  const me = !all && rows.findIndex((r) => r.id === meId) >= LIMIT ? rows.find((r) => r.id === meId) : undefined;
  const line = (r: Row) => (
    <li key={r.id} className={r.id === meId ? "me" : ""}>
      <span className={`medal ${published && r.rank <= 3 ? `m${r.rank}` : ""}`}>{published ? r.rank : "–"}</span>
      <span className="who">
        {published && r.rank === 1 && <span aria-hidden>👑 </span>}
        {r.name}
      </span>
      {published && (
        <span className="score">
          {r.pts}
          <small>pts</small>
        </span>
      )}
    </li>
  );
  return (
    <>
      <ol className="standings" style={{ marginTop: 10 }}>
        {shown.map(line)}
        {me && (
          <>
            <li className="gap" aria-hidden>
              ⋯
            </li>
            {line(me)}
          </>
        )}
      </ol>
      {rows.length > LIMIT && (
        <button type="button" className="see-all" onClick={() => setAll((a) => !a)}>
          {all ? "▴ Réduire" : `▾ Voir les ${rows.length} joueurs`}
        </button>
      )}
    </>
  );
}
