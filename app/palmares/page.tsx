import Link from "next/link";
import { CrowdBanner, LastReveal } from "../components/reveal-board";
import { crowdTop } from "@/lib/crowd";
import { Pane } from "../components/pane";
import { sql, ensureSchema } from "@/lib/db";
import { getUser } from "@/lib/auth";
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
  const picks = season && isLocked(season) && results
    ? await sql<{ user_id: number; category: Category; position: number; athlete_id: number | null }[]>`
        SELECT user_id, category, position, athlete_id FROM predictions WHERE season = ${season} AND position <= 10 AND athlete_id IS NOT NULL`
    : [];
  // par athlète dévoilé (ex-aequo compris) : combien l'avaient, combien pile à sa place
  const pickStat = new Map<string, { n: number; exact: number }>();
  if (results)
    for (const c of ["monde", "france"] as const)
      results[c].forEach((s, i) => {
        for (const x of [s, s.also]) {
          if (!x?.id) continue;
          const mine = picks.filter((p) => p.category === c && p.athlete_id === x.id);
          pickStat.set(`${c}-${x.id}`, { n: new Set(mine.map((p) => p.user_id)).size, exact: new Set(mine.filter((p) => p.position === i + 1).map((p) => p.user_id)).size });
        }
      });

  // joueurs connectés, saison close : chaque place dévoilée ouvre son récap
  const viewer = await getUser();
  const showWho = !!viewer && !!season && isLocked(season) && !!results;
  const inProgress = reveal && !reveal.complete;
  // top 10 des joueurs (pronos additionnés), annoncé une fois la saison close
  const crowd = viewer && season === now && isLocked(now) ? await crowdTop(now) : null;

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
            <li className="fp-pending">
              <span className="fpp-range">{hidden.length > 1 ? `${place(hidden[0])} → ${place(hidden.at(-1)!)}` : place(hidden[0])}</span>
              <span>{hidden.length > 1 ? `${hidden.length} places à dévoiler` : "à dévoiler"}</span>
            </li>
          )}
          {results[c].flatMap((a0, i) => [a0, a0.also].map((a, k) => {
            if (!a?.name) return null;
            const info = a.id ? athletes.get(a.id) : undefined;
            const cc = info?.country.trim() || EXTRA_FLAGS[a.name] || (c === "france" ? "FR" : "");
            const st = a.id ? pickStat.get(`${c}-${a.id}`) : undefined;
            const tile = (
              <div className="fp-tile">
                <span className="flag">{cc ? flag(cc) : "🏳️"}</span>
                <span className="fp-name">
                  <span className="nm">{info ? shortName(info.display_name, info.last_name) : a.name}</span>
                  <small>
                    {isNew(i + 1) && <span className="fp-new">Nouveau · </span>}
                    {info?.sport ?? ""}
                    {players > 0 && season === now && !showWho && (
                      <> · {st ? `${st.n} joueur${st.n > 1 ? "s" : ""} l'avai${st.n > 1 ? "ent" : "t"}${st.exact ? ` (${st.exact} pile à la ${place(i + 1)})` : ""}` : "personne ne l'avait"}</>
                    )}
                  </small>
                </span>
                {showWho && <span className="chev" aria-hidden>›</span>}
              </div>
            );
            return (
              <li key={`${i}-${k}`} className={`fp ${isNew(i + 1) ? "fresh" : ""} ${showWho ? "has-who" : ""}`}>
                <span className={`medal ${i < 3 ? `m${i + 1}` : ""}`}>{i + 1}</span>
                {showWho ? (
                  <Link href={`/palmares/${c}/${i + 1}?${new URLSearchParams({ ...(season !== now ? { saison: String(season) } : {}), ...(k ? { ex: "2" } : {}) })}`} className="fp-link">{tile}</Link>
                ) : tile}
              </li>
            );
          }))}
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

      {crowd && <CrowdBanner monde={crowd.top.monde[0]?.name} france={crowd.top.france[0]?.name} />}
      {results && <FichePicks key={top ?? ""} initial={(top === "france" || top === "monde" ? top : inProgress && reveal?.last ? reveal.last.category : "monde") as "monde" | "france"} monde={list("monde")} france={list("france")} />}
    </>
  );
}
