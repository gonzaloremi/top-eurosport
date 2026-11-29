import { Jersey } from "./jersey";
import { InfoTip } from "./info-tip";
import { JERSEY_HELP } from "./jersey-help";
import { rankBy, type Standing } from "@/lib/scoring";

type Key = "monde" | "france" | "total";

function ranked(standings: Standing[], k: Key) {
  return rankBy(standings.filter((s) => s.submitted), (s) => s[k], (s) => s.exact);
}

export function YellowJersey({ standings, meId, published }: { standings: Standing[]; meId: number; published: boolean }) {
  const rows = ranked(standings, "total");
  const top = published ? rows.slice(0, 3) : [];
  const order = [top[1], top[0], top[2]];
  return (
    <section className="game theme-yellow">
      <div className="art">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="kicker">Total Monde + France</div>
            <h2 style={{ fontSize: "2.6rem" }}>
              Maillot Jaune <InfoTip label="Le maillot jaune">{JERSEY_HELP.total}</InfoTip>
            </h2>
          </div>
          <span className="float"><Jersey variant="yellow" size={76} tilt={8} number={1} /></span>
        </div>
        {published && top.length > 0 && (
          <div className="podium">
            {order.map((r, i) =>
              r ? (
                <div key={r.row.userId} className={`step p${r.rank <= 3 ? r.rank : 3}`}>
                  {r.rank === 1 && <div style={{ fontSize: "1.6rem" }}>👑</div>}
                  <div className="name">{r.row.name}</div>
                  <div className="block">{r.rank}</div>
                  <div className="podium-pts">{r.row.total} pts</div>
                </div>
              ) : (
                <div key={`empty-${i}`} />
              )
            )}
          </div>
        )}
        <StandingsList rows={published ? rows.slice(3) : rows} k="total" meId={meId} published={published} />
      </div>
    </section>
  );
}

export function JerseyCard(props: {
  k: Key; title: string; sub: string; theme: string; variant: "rainbow" | "blue";
  standings: Standing[]; meId: number; published: boolean;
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
              <InfoTip label={props.title}>{props.k === "monde" ? JERSEY_HELP.monde : JERSEY_HELP.france}</InfoTip>
            </h2>
          </div>
          <Jersey variant={props.variant} size={58} tilt={-8} />
        </div>
        <StandingsList rows={rows} k={props.k} meId={props.meId} published={props.published} />
      </div>
    </section>
  );
}

function StandingsList({
  rows, k, meId, published,
}: { rows: { rank: number; row: Standing }[]; k: Key; meId: number; published: boolean }) {
  if (rows.length === 0 && !published) return <p className="muted" style={{ marginTop: 12 }}>Personne n&apos;a envoyé ses pronos.</p>;
  return (
    <ol className="standings" style={{ marginTop: 10 }}>
      {rows.map(({ rank, row }) => (
        <li key={row.userId} className={row.userId === meId ? "me" : ""}>
          <span className={`medal ${published && rank <= 3 ? `m${rank}` : ""}`}>{published ? rank : "–"}</span>
          <span className="who">{row.name}</span>
          {published && <span className="score">{row[k]}<small>pts</small></span>}
        </li>
      ))}
    </ol>
  );
}
