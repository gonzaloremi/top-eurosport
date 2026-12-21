import Link from "next/link";
import { LastReveal } from "../components/reveal-board";
import { Pane } from "../components/pane";
import { sql, ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getResults, revealState, standingsVisible } from "@/lib/data";
import { currentSeason, isLocked, type Category } from "@/lib/season";
import { flag, shortName } from "@/lib/search";
import { FichePicks, HiddenBlock } from "../components/fiche-picks";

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
  const visible = !!season && (await standingsVisible(season));
  const players = visible ? (await sql`SELECT count(DISTINCT user_id)::int n FROM predictions WHERE season = ${season} AND position <= 10`)[0].n : 0;
  const picked = visible
    ? await sql<{ category: Category; athlete_id: number; n: number; exact: number }[]>`
        SELECT p.category, p.athlete_id, count(DISTINCT p.user_id)::int n,
               count(DISTINCT p.user_id) FILTER (WHERE r.position = p.position)::int exact
        FROM predictions p JOIN results r ON r.season = p.season AND r.category = p.category AND r.athlete_id = p.athlete_id
        WHERE p.season = ${season} AND p.position <= 10
        GROUP BY p.category, p.athlete_id`
    : [];
  const pickStat = new Map(picked.map((p) => [`${p.category}-${p.athlete_id}`, p]));

  // joueurs connectés, saison close : chaque place dévoilée ouvre son récap
  const viewer = await getUser();
  const showWho = !!viewer && visible && !!results;
  const inProgress = reveal && !reveal.complete;

  const list = (c: Category) => {
    if (!results || !reveal) return null;
    const hidden = results[c].map((a, i) => i + 1).filter((pos) => !results[c][pos - 1].name);
    const isNew = (pos: number) => !!inProgress && reveal.latest.some((l) => l.category === c && l.position === pos);
    return (
      <Pane tone={c === "monde" ? "arc" : "bleu"} className="fiche-list">
        <div className="fl-head">
          <h2>{c === "monde" ? "Monde" : "France"}</h2>
          {inProgress && <span className="muted small">{reveal[c].count}/10 dévoilées</span>}
        </div>
        <ol className="fiche-picks" style={{ marginTop: 10 }}>
          {hidden.length > 0 && (
            <HiddenBlock from={hidden[0]} to={hidden.at(-1)!}>
              {hidden.map((pos) => (
                <li key={pos} className="fp waiting">
                  <span className={`medal ${pos <= 3 ? `m${pos}` : ""}`}>{pos}</span>
                  <div className="fp-tile"><span className="fp-lock">🔒</span><span className="fp-name"><small>À dévoiler</small></span></div>
                </li>
              ))}
            </HiddenBlock>
          )}
          {results[c].map((a0, i) => {
            if (!a0.name) return null;
            const a = results[c][i];
            const info = a.id ? athletes.get(a.id) : undefined;
            const cc = info?.country.trim() || EXTRA_FLAGS[a.name] || (c === "france" ? "FR" : "");
            const st = a.id ? pickStat.get(`${c}-${a.id}`) : undefined;
            const tile = (
              <div className="fp-tile">
                <span className="flag">{cc ? flag(cc) : "🏳️"}</span>
                <span className="fp-name">
                  <span className="nm">{info ? shortName(info.display_name, info.last_name) : a.name}</span>
                  <small>
                    {info?.sport ?? ""}
                    {players > 0 && season === now && !showWho && (
                      <> · {st ? `${st.n} joueur${st.n > 1 ? "s" : ""} l'avai${st.n > 1 ? "ent" : "t"}${st.exact ? ` (${st.exact} pile à la ${place(i + 1)})` : ""}` : "personne ne l'avait"}</>
                    )}
                  </small>
                </span>
                {isNew(i + 1) && <span className="chip new">nouveau</span>}
                {showWho && <span className="chev" aria-hidden>›</span>}
              </div>
            );
            return (
              <li key={i} className={`fp ${isNew(i + 1) ? "fresh" : ""} ${showWho ? "has-who" : ""}`}>
                <span className={`medal ${i < 3 ? `m${i + 1}` : ""}`}>{i + 1}</span>
                {showWho ? (
                  <Link href={`/palmares/${c}/${i + 1}${season !== now ? `?saison=${season}` : ""}`} className="fp-link">{tile}</Link>
                ) : tile}
              </li>
            );
          })}
        </ol>
      </Pane>
    );
  };

  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <h1>Résultats</h1>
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
      {inProgress && reveal.last && (
        <LastReveal reveal={reveal}
          href={`/palmares?${new URLSearchParams({ ...(season !== now ? { saison: String(season) } : {}), top: reveal.last.category })}`} />
      )}

      {results && <FichePicks key={top ?? ""} initial={(top === "france" || top === "monde" ? top : inProgress && reveal?.last ? reveal.last.category : "monde") as "monde" | "france"} monde={list("monde")} france={list("france")} />}
    </>
  );
}
