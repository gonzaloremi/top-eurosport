import Link from "next/link";
import { sql, ensureSchema } from "@/lib/db";
import { getResults, revealState } from "@/lib/data";
import { currentSeason, isLocked, type Category } from "@/lib/season";
import { flag, shortName } from "@/lib/search";
import { FichePicks } from "../components/fiche-picks";

// Drapeaux des athlètes historiques absents du catalogue
const EXTRA_FLAGS: Record<string, string> = { "Simone Biles": "US" };
const place = (n: number) => (n === 1 ? "1re" : `${n}e`);

/** Top 10 Eurosport : verdict officiel de chaque saison, révélé place par place pour la saison en cours. */
export default async function TopEurosport({ searchParams }: { searchParams: Promise<{ saison?: string; top?: string }> }) {
  await ensureSchema();
  const now = currentSeason();
  const rows = await sql`SELECT DISTINCT season FROM results ORDER BY season DESC`;
  const seasons = [...new Set([...(isLocked(now) ? [now] : []), ...rows.map((r) => r.season as number)])].sort((a, b) => b - a);
  const { saison, top } = await searchParams;
  const season = seasons.includes(Number(saison)) ? Number(saison) : seasons[0];
  const results = season ? await getResults(season) : null;
  const reveal = results ? revealState(results) : null;
  const athletes = new Map(
    (await sql<{ id: number; country: string; sport: string; display_name: string; last_name: string }[]>`
      SELECT id, country, sport, display_name, last_name FROM athletes`).map((a) => [a.id, a])
  );
  // combien de joueurs avaient chaque athlète dévoilé dans leur top 10 (et à la bonne place)
  const players = season && isLocked(season) ? (await sql`SELECT count(DISTINCT user_id)::int n FROM predictions WHERE season = ${season} AND position <= 10`)[0].n : 0;
  const picked = season && isLocked(season)
    ? await sql<{ category: Category; athlete_id: number; n: number; exact: number }[]>`
        SELECT p.category, p.athlete_id, count(DISTINCT p.user_id)::int n,
               count(DISTINCT p.user_id) FILTER (WHERE r.position = p.position)::int exact
        FROM predictions p JOIN results r ON r.season = p.season AND r.category = p.category AND r.athlete_id = p.athlete_id
        WHERE p.season = ${season} AND p.position <= 10
        GROUP BY p.category, p.athlete_id`
    : [];
  const pickStat = new Map(picked.map((p) => [`${p.category}-${p.athlete_id}`, p]));
  const inProgress = reveal && !reveal.complete;

  const list = (c: Category) => {
    if (!results || !reveal) return null;
    const out: ({ from: number; to: number } | { i: number })[] = [];
    results[c].forEach((a, i) => {
      const last = out.at(-1);
      if (a.name) out.push({ i });
      else if (last && "from" in last && last.to === i) last.to = i + 1;
      else out.push({ from: i + 1, to: i + 1 });
    });
    const isNew = (pos: number) => !!inProgress && reveal.latest.some((l) => l.category === c && l.position === pos);
    return (
      <section className={`soft-card tone-${c === "monde" ? "arc" : "bleu"} fiche-list`}>
        <div className="fl-head">
          <h2>Top 10 {c === "monde" ? "Monde" : "France"}</h2>
          {inProgress && <span className="muted small">{reveal[c].count}/10 dévoilées</span>}
        </div>
        <ol className="fiche-picks" style={{ marginTop: 10 }}>
          {out.map((g) => {
            if ("from" in g)
              return (
                <li key={`r${g.from}`} className="fp hidden-range">
                  <span className="medal">{g.from === g.to ? g.from : `${g.from}–${g.to}`}</span>
                  <div className="fp-tile">🔒 À dévoiler</div>
                </li>
              );
            const a = results[c][g.i];
            const info = a.id ? athletes.get(a.id) : undefined;
            const cc = info?.country.trim() || EXTRA_FLAGS[a.name] || (c === "france" ? "FR" : "");
            const st = a.id ? pickStat.get(`${c}-${a.id}`) : undefined;
            return (
              <li key={g.i} className={`fp ${isNew(g.i + 1) ? "fresh" : ""}`}>
                <span className={`medal ${g.i < 3 ? `m${g.i + 1}` : ""}`}>{g.i + 1}</span>
                <div className="fp-tile">
                  <span className="flag">{cc ? flag(cc) : "🏳️"}</span>
                  <span className="fp-name">
                    <span className="nm">{info ? shortName(info.display_name, info.last_name) : a.name}</span>
                    <small>
                      {info?.sport ?? ""}
                      {players > 0 && season === now && (
                        <> · {st ? `${st.n} joueur${st.n > 1 ? "s" : ""} l'avai${st.n > 1 ? "ent" : "t"}${st.exact ? ` (${st.exact} pile à la ${place(g.i + 1)})` : ""}` : "personne ne l'avait"}</>
                      )}
                    </small>
                  </span>
                  {isNew(g.i + 1) && <span className="chip new">nouveau</span>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  };

  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <div>
          <div className="kicker">Le verdict officiel</div>
          <h1>Top 10 Eurosport</h1>
        </div>
        {seasons.length > 1 && (
          <nav className="season-switch">
            {seasons.map((s) => (
              <Link key={s} href={`/palmares?saison=${s}`} className={s === season ? "active" : ""}>
                {s}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {reveal && !reveal.started && (
        <p className="alert ok" style={{ marginBottom: 16 }}>
          🎬 Eurosport dévoile son top 10 {season} place par place, de la 10e à la 1re. Chaque révélation apparaîtra ici
          et mettra le classement à jour.
        </p>
      )}
      {inProgress && reveal.started && (
        <div className="reveal-status">
          <span className="rs-dot" aria-hidden />
          <div>
            <strong>
              Révélation en cours ·{" "}
              {reveal.monde.deepest === reveal.france.deepest && reveal.monde.deepest
                ? `jusqu'à la ${place(reveal.monde.deepest)} place`
                : `Monde ${reveal.monde.count}/10 · France ${reveal.france.count}/10`}
            </strong>
            <small>
              Dernière révélation : {reveal.latest.map((l) => `${place(l.position)} ${l.category === "monde" ? "Monde" : "France"}, ${l.name}`).join(" · ")}
            </small>
          </div>
        </div>
      )}

      {results && <FichePicks initial={top === "france" ? "france" : "monde"} monde={list("monde")} france={list("france")} />}
    </>
  );
}
