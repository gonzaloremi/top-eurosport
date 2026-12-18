import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { computeStandings, getMembers, getMyLeagues, hasResults } from "@/lib/data";
import { currentSeason, isLocked, timeLeft } from "@/lib/season";
import { JerseyCard, YellowJersey } from "../components/standings";
import { InfoTip } from "../components/info-tip";
import { JerseysHelp } from "../components/jersey-help";
import { RevealBoard } from "../components/reveal-board";

/** Classement général : tous les joueurs, toutes ligues confondues. */
export default async function ClassementGeneral({ searchParams }: { searchParams: Promise<{ saison?: string; ligue?: string }> }) {
  const user = await requireUser();
  await ensureSchema();
  const now = currentSeason();
  const seasonRows = await sql`SELECT DISTINCT season FROM predictions WHERE position <= 10 ORDER BY season DESC`;
  const seasons = [...new Set([now, ...seasonRows.map((r) => r.season as number)])].filter((s) => s <= now).sort((a, b) => b - a);
  const { saison, ligue } = await searchParams;
  const season = saison && seasons.includes(Number(saison)) ? Number(saison) : now;
  const locked = isLocked(season);

  // Périmètre : tous les joueurs, ou une de mes ligues
  const myLeagues = await getMyLeagues(user.id);
  const league = typeof ligue === "string" ? myLeagues.find((l) => l.code === ligue.toUpperCase()) : undefined;
  const players = league
    ? await getMembers(league.id)
    : await sql<{ id: number; display_name: string }[]>`SELECT id, display_name FROM users ORDER BY created_at`;
  const q = (extra: Record<string, string>) =>
    `/classement?${new URLSearchParams({ ...(league ? { ligue: league.code } : {}), ...(season !== now ? { saison: String(season) } : {}), ...extra })}`;
  const { standings, results, preds, reveal } = await computeStandings(players, season, user.id);
  const submitted = standings.filter((s) => s.submitted);
  const complete = players.filter((u) => {
    const p = preds.get(u.id);
    return p && p.monde.slice(0, 10).filter((x) => x.name).length + p.france.slice(0, 10).filter((x) => x.name).length === 20;
  }).length;
  const published = hasResults(results);

  return (
    <>
      <div className="section-title" style={{ marginTop: 6, flexWrap: "wrap" }}>
        <div>
          <div className="kicker">
            {league ? "Ligue" : "Toutes les ligues"} · saison {season}{" "}
            <InfoTip label="Comment ça marche" kicker="Comment ça marche" title="Les 3 maillots">
              <JerseysHelp />
            </InfoTip>
          </div>
          <h1>{league ? league.name : "Tous les joueurs"}</h1>
        </div>
        {seasons.length > 1 && (
          <nav className="season-switch">
            {seasons.map((s) => (
              <Link key={s} href={q({ saison: String(s) })} className={s === season ? "active" : ""}>
                {s}
              </Link>
            ))}
          </nav>
        )}
      </div>

      <nav className="scope-switch" aria-label="Périmètre du classement">
        <Link href={`/classement${season !== now ? `?saison=${season}` : ""}`} className={!league ? "active" : ""}>
          🌍 Tous les joueurs
        </Link>
        {myLeagues.map((l) => (
          <Link
            key={l.id}
            href={`/classement?${new URLSearchParams({ ligue: l.code, ...(season !== now ? { saison: String(season) } : {}) })}`}
            className={league?.id === l.id ? "active" : ""}
          >
            {l.name}
          </Link>
        ))}
      </nav>

      {!locked ? (
        <section className="card">
          <div className="kicker">Pronostics en cours</div>
          <h2 style={{ fontSize: "2rem" }}>Clôture dans {timeLeft(season)}</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            {players.length} joueur{players.length > 1 ? "s" : ""} inscrit{players.length > 1 ? "s" : ""} ·{" "}
            {complete} prono{complete > 1 ? "s" : ""} complet{complete > 1 ? "s" : ""}. Le classement
            s&apos;affichera après la clôture, avec les tops officiels.
          </p>
          <Link href="/pronos" className="btn blue" style={{ marginTop: 14 }}>
            Mes pronos
          </Link>
        </section>
      ) : (
        <>
          {!published ? (
            <p className="alert ok" style={{ marginBottom: 22 }}>
              🔒 Pronos fermés · {submitted.length} joueurs en lice. Eurosport dévoile son top 10 place par place : le
              classement se met à jour à chaque révélation.
            </p>
          ) : (
            <RevealBoard results={results} reveal={reveal} season={season} />
          )}
          <YellowJersey standings={standings} meId={user.id} published={published} />
          <div className="grid2">
            <JerseyCard k="monde" title="Maillot Arc-en-ciel" sub="Top 10 Monde" theme="theme-rainbow" variant="rainbow" standings={standings} meId={user.id} published={published} />
            <JerseyCard k="france" title="Maillot Bleu" sub="Top 10 France" theme="theme-blue" variant="blue" standings={standings} meId={user.id} published={published} />
          </div>
        </>
      )}
    </>
  );
}
