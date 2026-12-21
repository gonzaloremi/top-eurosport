import { Jersey } from "./jersey";
import { InfoTip } from "./info-tip";
import { ExpandableStandings } from "./expandable-standings";
import { JerseyHelp } from "./jersey-help";
import { rankBy, type Standing } from "@/lib/scoring";

type Key = "monde" | "france" | "total";

function ranked(standings: Standing[], k: Key) {
  // départage : à points égaux, le plus d'athlètes trouvés dans ce top 10 passe devant
  return rankBy(standings.filter((s) => s.submitted), (s) => s[k], (s) => s.found[k]);
}

export function YellowJersey({ standings, meId, published, linkQuery }: { standings: Standing[]; meId: number; published: boolean; linkQuery?: string }) {
  const rows = ranked(standings, "total");
  return (
    <section className="game theme-yellow">
      <div className="art">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="kicker">Total Monde + France</div>
            <h2 style={{ fontSize: "2.6rem" }}>
              Maillot Jaune <InfoTip label="Le maillot jaune" kicker="Les maillots" title="Maillot jaune"><JerseyHelp k="total" /></InfoTip>
            </h2>
          </div>
          <span className="float"><Jersey variant="yellow" size={76} tilt={8} number={1} /></span>
        </div>
        <StandingsList rows={rows} k="total" meId={meId} published={published} linkQuery={linkQuery} />
      </div>
    </section>
  );
}

export function JerseyCard(props: {
  k: Key; title: string; sub: string; theme: string; variant: "rainbow" | "blue";
  standings: Standing[]; meId: number; published: boolean; linkQuery?: string;
}) {
  const rows = ranked(props.standings, props.k);
  return (
    <section className={`game ${props.theme}`}>
      {props.variant === "rainbow" && <div className="rainbow-band" />}
      <div className="art">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="kicker">{props.sub}</div>
            <h2 style={{ fontSize: "2.1rem" }}>
              {props.title}{" "}
              <InfoTip label={props.title} kicker="Les maillots" title={props.title}><JerseyHelp k={props.k === "monde" ? "monde" : "france"} /></InfoTip>
            </h2>
          </div>
          <Jersey variant={props.variant} size={58} tilt={-8} />
        </div>
        <StandingsList rows={rows} k={props.k} meId={props.meId} published={props.published} linkQuery={props.linkQuery} />
      </div>
    </section>
  );
}

/** Lignes de classement d'un maillot, avec l'évolution depuis la dernière révélation. */
export function standingRows(standings: Standing[], k: Key) {
  const rows = ranked(standings, k);
  const withPrev = rows.filter((r) => r.row.prev);
  const prevRank = new Map(
    withPrev.length
      ? rankBy(withPrev.map((r) => r.row), (s) => s.prev![k], (s) => s.prev!.found[k]).map(({ rank, row }) => [row.userId, rank])
      : []
  );
  return rows.map(({ rank, row }) => {
    const before = prevRank.get(row.userId);
    return {
      rank, id: row.userId, name: row.name, pts: row[k], found: row.found[k],
      move: before !== undefined ? before - rank : undefined,
      gain: row.prev ? row[k] - row.prev[k] : undefined,
    };
  });
}

function StandingsList({
  rows, k, meId, published, linkQuery,
}: { rows: { rank: number; row: Standing }[]; k: Key; meId: number; published: boolean; linkQuery?: string }) {
  if (rows.length === 0 && !published) return <p className="muted" style={{ marginTop: 12 }}>Personne n&apos;a envoyé ses pronos.</p>;
  return <ExpandableStandings meId={meId} published={published} rows={standingRows(rows.map((r) => r.row), k)}
    linkQuery={linkQuery === undefined ? undefined : linkQuery + (k === "total" ? "" : `&maillot=${k === "monde" ? "arc" : "bleu"}`)} />;
}
