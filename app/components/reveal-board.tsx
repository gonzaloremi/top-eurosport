import type { Slots } from "@/lib/data";
import type { revealState } from "@/lib/data";
import { Jersey } from "./jersey";

type Reveal = ReturnType<typeof revealState>;
const CAT = { monde: "Monde", france: "France" } as const;
const place = (n: number) => (n === 1 ? "1re" : `${n}e`);

/** Tops officiels en cours de révélation : places dévoilées, places encore secrètes, dernière révélation. */
export function RevealBoard({ results, reveal, season }: { results: Slots; reveal: Reveal; season: number }) {
  const { monde, france } = reveal;
  const title = reveal.complete
    ? `Tops 10 officiels ${season}`
    : monde.deepest === france.deepest && monde.deepest
      ? `Dévoilé jusqu'à la ${place(monde.deepest)} place`
      : `Monde : ${monde.deepest ? `jusqu'à la ${place(monde.deepest)}` : "rien encore"} · France : ${france.deepest ? `jusqu'à la ${place(france.deepest)}` : "rien encore"}`;
  const isNew = (c: "monde" | "france", pos: number) =>
    !reveal.complete && reveal.latest.some((l) => l.category === c && l.position === pos);
  return (
    <section className="card reveal-board">
      <div className="kicker">{reveal.complete ? "Verdict Eurosport" : "🎬 Révélation en cours"}</div>
      <h2 style={{ marginBottom: 4 }}>{title}</h2>
      {!reveal.complete && (
        <p className="muted small">
          Chaque place dévoilée par Eurosport débloque les pronos de tout le monde à cette place et met le classement à jour.
        </p>
      )}
      <div className="picks official">
        {(["monde", "france"] as const).map((c) => (
          <div key={c}>
            <div className="row" style={{ gap: 8 }}>
              <Jersey variant={c === "monde" ? "rainbow" : "blue"} size={28} />
              <strong>{CAT[c]}</strong>
              {!reveal.complete && <span className="muted small">· {reveal[c].count}/10</span>}
            </div>
            <ol>
              {withHiddenRanges(results[c], (a) => !a.name).map((g) =>
                g.kind === "range" ? (
                  <HiddenRange key={`r${g.from}`} from={g.from} to={g.to} label="🔒 à dévoiler" />
                ) : (
                  <li key={g.index} className={isNew(c, g.index + 1) ? "new" : ""}>
                    <span className="grow">{g.item.name}</span>
                    {isNew(c, g.index + 1) && <span className="chip new">nouveau</span>}
                  </li>
                )
              )}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Regroupe les places consécutives encore cachées en une seule ligne « 1 – 7 🔒 ». */
export function withHiddenRanges<T>(items: T[], hidden: (t: T) => boolean) {
  const out: ({ kind: "item"; item: T; index: number } | { kind: "range"; from: number; to: number })[] = [];
  items.forEach((item, i) => {
    const last = out.at(-1);
    if (!hidden(item)) out.push({ kind: "item", item, index: i });
    else if (last?.kind === "range" && last.to === i) last.to = i + 1;
    else out.push({ kind: "range", from: i + 1, to: i + 1 });
  });
  return out;
}

export function HiddenRange({ from, to, label }: { from: number; to: number; label: string }) {
  return (
    <li className="range secret" data-range={from === to ? `${from}` : `${from}–${to}`} style={{ counterIncrement: `p ${to - from + 1}` }}>
      <span className="grow">{label}</span>
    </li>
  );
}
