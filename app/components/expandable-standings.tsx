"use client";

import Link from "next/link";
import { useState } from "react";

/** move : places gagnées (+) ou perdues (−) depuis la dernière révélation ; gain : points gagnés. */
type Row = { rank: number; id: number; name: string; pts: number; found?: number; move?: number; gain?: number };
const LIMIT = 10;

/**
 * Classement direct : 10 premiers, « Voir tout » au-delà (ma ligne reste toujours visible).
 * Avec `linkQuery`, chaque joueur ouvre sa fiche (/joueur/<id><linkQuery>).
 */
export function ExpandableStandings({
  rows, meId, published, linkQuery,
}: { rows: Row[]; meId: number; published: boolean; linkQuery?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, LIMIT);
  const me = !all && rows.findIndex((r) => r.id === meId) >= LIMIT ? rows.find((r) => r.id === meId) : undefined;
  const line = (r: Row) => {
    const content = (
      <>
        <span className={`medal ${published && r.rank <= 3 ? `m${r.rank}` : ""}`}>{published ? r.rank : "–"}</span>
        <span className="who">
          {published && r.rank === 1 && <span aria-hidden>👑 </span>}
          {r.name}
        </span>
        {published && r.move !== undefined && (
          <span className={`move ${r.move > 0 ? "up" : r.move < 0 ? "down" : "same"}`}
            title={r.move ? `${Math.abs(r.move)} place${Math.abs(r.move) > 1 ? "s" : ""} ${r.move > 0 ? "gagnée" : "perdue"}${Math.abs(r.move) > 1 ? "s" : ""} depuis la dernière révélation` : "même place"}>
            {r.move > 0 ? `▲${r.move}` : r.move < 0 ? `▼${-r.move}` : "="}
          </span>
        )}
        {published && r.found !== undefined && (
          <span className="found-col" title={`${r.found} athlète${r.found > 1 ? "s" : ""} trouvé${r.found > 1 ? "s" : ""} dans le top 10 (départage)`}>{r.found}</span>
        )}
        {published && <span className="score">{r.pts}</span>}
        {linkQuery !== undefined && <span className="chev" aria-hidden>›</span>}
      </>
    );
    return (
      <li key={r.id} className={`${r.id === meId ? "me" : ""} ${linkQuery !== undefined ? "tap" : ""}`}>
        {linkQuery !== undefined ? (
          <Link href={`/joueur/${r.id}${linkQuery}`} className="row-btn">{content}</Link>
        ) : (
          content
        )}
      </li>
    );
  };
  return (
    <>
      {published && (
        <div className={`st-head ${linkQuery !== undefined ? "tap" : ""}`} aria-hidden>
          <span className="grow" />
          {rows.some((r) => r.found !== undefined) && <span className="found-col">Trouvés</span>}
          <span className="score">Pts</span>
        </div>
      )}
      <ol className="standings" style={{ marginTop: published ? 2 : 10 }}>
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
