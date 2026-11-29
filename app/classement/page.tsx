import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { computeStandings, hasResults } from "@/lib/data";
import { currentSeason, isLocked, timeLeft } from "@/lib/season";
import { JerseyCard, YellowJersey } from "../components/standings";

/** Classement général : tous les joueurs, toutes ligues confondues. */
export default async function ClassementGeneral({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  const user = await requireUser();
  await ensureSchema();
  const now = currentSeason();
  const seasonRows = await sql`SELECT DISTINCT season FROM predictions WHERE position <= 10 ORDER BY season DESC`;
  const seasons = [...new Set([now, ...seasonRows.map((r) => r.season as number)])].filter((s) => s <= now).sort((a, b) => b - a);
  const { saison } = await searchParams;
  const season = saison && seasons.includes(Number(saison)) ? Number(saison) : now;
  const locked = isLocked(season);

  const players = await sql<{ id: number; display_name: string }[]>`SELECT id, display_name FROM users ORDER BY created_at`;
  const { standings, results } = await computeStandings(players, season);
  const submitted = standings.filter((s) => s.submitted);
  const published = hasResults(results);

  return (
    <>
      <div className="section-title" style={{ marginTop: 6, flexWrap: "wrap" }}>
        <div>
          <div className="kicker">Toutes les ligues · saison {season}</div>
          <h1>Classement général</h1>
        </div>
        {seasons.length > 1 && (
          <nav className="season-switch">
            {seasons.map((s) => (
              <Link key={s} href={`/classement?saison=${s}`} className={s === season ? "active" : ""}>
                {s}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {!locked ? (
        <section className="card">
          <div className="kicker">Pronostics en cours</div>
          <h2 style={{ fontSize: "2rem" }}>Clôture dans {timeLeft(season)}</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            {players.length} joueur{players.length > 1 ? "s" : ""} inscrit{players.length > 1 ? "s" : ""} ·{" "}
            {submitted.length} prono{submitted.length > 1 ? "s" : ""} envoyé{submitted.length > 1 ? "s" : ""}. Le classement
            général s&apos;affichera après la clôture, avec les tops officiels.
          </p>
          <Link href="/pronos" className="btn blue" style={{ marginTop: 14 }}>
            Mes pronos
          </Link>
        </section>
      ) : (
        <>
          {!published && (
            <p className="alert ok" style={{ marginBottom: 22 }}>
              🔒 Pronos fermés · {submitted.length} joueurs en lice, verdict Eurosport fin décembre.
            </p>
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
