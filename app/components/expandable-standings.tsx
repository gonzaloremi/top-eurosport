"use client";

import { useEffect, useState } from "react";
import { playerPicks, type PickLine } from "../actions";

/** move : places gagnées (+) ou perdues (−) depuis la dernière révélation ; gain : points gagnés. */
type Row = { rank: number; id: number; name: string; pts: number; move?: number; gain?: number };
type Cat = "monde" | "france";
const LIMIT = 10;
const CAT_LABEL: Record<Cat, string> = { monde: "Monde", france: "France" };

/** Regroupe les places encore cachées en « 1–7 🔒 ». */
function PickList({ lines, mine }: { lines: PickLine[]; mine: boolean }) {
  const out: (PickLine | { from: number; to: number })[] = [];
  for (const l of lines) {
    const last = out.at(-1);
    if (!(l.hidden && !mine)) out.push(l);
    else if (last && "from" in last && last.to === l.position - 1) last.to = l.position;
    else out.push({ from: l.position, to: l.position });
  }
  return (
    <ol className="pp-list">
      {out.map((g) =>
        "from" in g ? (
          <li key={`r${g.from}`} className="pp-hidden">
            <span className="pp-pos">{g.from === g.to ? g.from : `${g.from}–${g.to}`}</span>
            <span className="grow">🔒 pas encore dévoilé</span>
          </li>
        ) : (
          <li key={g.position} className={g.hidden ? "pp-wait" : ""}>
            <span className="pp-pos">{g.position}</span>
            <span className="grow">{g.athlete || <span className="pp-empty">—</span>}</span>
            {!g.hidden && g.athlete &&
              (g.pending ? <span className="pts pts-wait" title="Peut encore apparaître plus haut">?</span>
                : <span className={`pts pts-${g.points}`}>{g.points}</span>)}
          </li>
        )
      )}
    </ol>
  );
}

function PlayerPicks({ id, season, cats, mine }: { id: number; season: number; cats: Cat[]; mine: boolean }) {
  const [data, setData] = useState<Awaited<ReturnType<typeof playerPicks>> | "loading">("loading");
  useEffect(() => {
    let live = true;
    playerPicks(id, season).then((d) => live && setData(d), () => live && setData(null));
    return () => { live = false; };
  }, [id, season]);
  if (data === "loading") return <div className="pp pp-loading">Chargement…</div>;
  if (!data) return <div className="pp pp-loading">Pronos indisponibles.</div>;
  return (
    <div className={`pp ${cats.length > 1 ? "two" : ""}`}>
      {cats.map((c) => (
        <div key={c}>
          {cats.length > 1 && (
            <div className="pp-cat">
              {CAT_LABEL[c]} <span>· {(() => { const n = data[c].reduce((t, l) => t + l.points, 0); return `${n} pt${n > 1 ? "s" : ""}`; })()}</span>
            </div>
          )}
          <PickList lines={data[c]} mine={mine} />
        </div>
      ))}
    </div>
  );
}

/**
 * Classement direct : 10 premiers, « Voir tout » au-delà (ma ligne reste toujours visible).
 * Avec `picks`, toucher un joueur déplie ses pronos et ses points par athlète.
 */
export function ExpandableStandings({
  rows, meId, published, picks,
}: { rows: Row[]; meId: number; published: boolean; picks?: { season: number; cats: Cat[] } }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const shown = all ? rows : rows.slice(0, LIMIT);
  const me = !all && rows.findIndex((r) => r.id === meId) >= LIMIT ? rows.find((r) => r.id === meId) : undefined;
  const line = (r: Row) => {
    const isOpen = open === r.id;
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
        {published && !!r.gain && <span className="gain">+{r.gain}</span>}
        {published && (
          <span className="score">
            {r.pts}
            <small>pts</small>
          </span>
        )}
        {picks && <span className={`chev ${isOpen ? "open" : ""}`} aria-hidden>›</span>}
      </>
    );
    return (
      <li key={r.id} className={`${r.id === meId ? "me" : ""} ${picks ? "tap" : ""} ${isOpen ? "open" : ""}`}>
        {picks ? (
          <button type="button" className="row-btn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
            {content}
          </button>
        ) : (
          content
        )}
        {picks && isOpen && <PlayerPicks id={r.id} season={picks.season} cats={picks.cats} mine={r.id === meId} />}
      </li>
    );
  };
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
