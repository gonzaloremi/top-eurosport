import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { computeStandings, getMembers, getMyLeagues, hasResults } from "@/lib/data";
import { currentSeason, isLocked, timeLeft } from "@/lib/season";
import { standingRows } from "../components/standings";
import { JerseyTabs, type JerseyKey } from "../components/jersey-tabs";
import { ScopeSelect } from "../components/scope-select";
import { InfoTip } from "../components/info-tip";
import { JerseyHelp, JerseysHelp } from "../components/jersey-help";
import { CrowdBanner, LastReveal } from "../components/reveal-board";
import { crowdTop } from "@/lib/crowd";

/** Classement général : tous les joueurs, toutes ligues confondues. */
export default async function ClassementGeneral({ searchParams }: { searchParams: Promise<{ saison?: string; ligue?: string; maillot?: string }> }) {
  const user = await requireUser();
  await ensureSchema();
  const now = currentSeason();
  const seasonRows = await sql`SELECT DISTINCT season FROM predictions WHERE position <= 10 ORDER BY season DESC`;
  const seasons = [...new Set([now, ...seasonRows.map((r) => r.season as number)])].filter((s) => s <= now).sort((a, b) => b - a);
  const { saison, ligue, maillot } = await searchParams;
  const season = saison && seasons.includes(Number(saison)) ? Number(saison) : now;
  const locked = isLocked(season);

  // Périmètre : tous les joueurs, ou une de mes ligues
  const myLeagues = await getMyLeagues(user.id);
  // Par défaut : ma première ligue ; « ?ligue=general » pour tous les joueurs.
  const league =
    typeof ligue === "string" ? myLeagues.find((l) => l.code === ligue.toUpperCase()) : myLeagues[0];
  const players = league
    ? await getMembers(league.id)
    : await sql<{ id: number; display_name: string }[]>`SELECT id, display_name FROM users ORDER BY created_at`;
  const q = (extra: Record<string, string>) =>
    `/classement?${new URLSearchParams({ ligue: league ? league.code : "general", ...(season !== now ? { saison: String(season) } : {}), ...extra })}`;
  const { standings, results, preds, reveal } = await computeStandings(players, season, user.id);
  const complete = players.filter((u) => {
    const p = preds.get(u.id);
    return p && p.monde.slice(0, 10).filter((x) => x.name).length + p.france.slice(0, 10).filter((x) => x.name).length === 20;
  }).length;
  const published = hasResults(results);
  const crowd = locked && season === now ? await crowdTop(season) : null;

  const initial: JerseyKey = maillot === "arc" || maillot === "bleu" ? maillot : "jaune";
  const seasonQ: Record<string, string> = season !== now ? { saison: String(season) } : {};
  const scopes = [
    { value: "", label: `🌍 Général`, href: `/classement?${new URLSearchParams({ ligue: "general", ...seasonQ })}` },
    ...myLeagues.map((l) => ({ value: l.code, label: `🏆 ${l.name}`, href: `/classement?${new URLSearchParams({ ligue: l.code, ...seasonQ })}` })),
  ];
  const tip = (k: "total" | "monde" | "france", title: string) => (
    <InfoTip label={title} kicker="Les maillots" title={title}><JerseyHelp k={k} /></InfoTip>
  );

  return (
    <>
      <div className="section-title" style={{ marginTop: 6, flexWrap: "wrap" }}>
        <div>
          <div className="kicker">
            Saison {season}{" "}
            <InfoTip label="Comment ça marche" kicker="Comment ça marche" title="Les 3 maillots">
              <JerseysHelp />
            </InfoTip>
          </div>
          <h1>Classement</h1>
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

      <ScopeSelect options={scopes} value={league?.code ?? ""} />

      {!locked ? (
        <section className="card">
          <div className="kicker">Pronostics en cours</div>
          <h2 style={{ fontSize: "2rem" }}>Clôture dans {timeLeft(season)}</h2>
          <p className="muted" style={{ marginTop: 6 }}>
            {complete} prono{complete > 1 ? "s" : ""} complet{complete > 1 ? "s" : ""}. Le classement
            s&apos;affichera après la clôture, avec les tops officiels.
          </p>
          <Link href="/pronos" className="btn blue" style={{ marginTop: 14 }}>
            Mes pronos
          </Link>
        </section>
      ) : (
        <>
          {!published && (
            <p className="alert ok" style={{ marginBottom: 16 }}>
              🔒 Pronos fermés. Eurosport dévoile son top 10 place par place : le classement se met à jour à chaque révélation.
            </p>
          )}
          {reveal.last && (
            <LastReveal reveal={reveal}
              href={`/palmares/${reveal.last.category}/${reveal.last.position}?${new URLSearchParams({ ...seasonQ, ...(reveal.last.second ? { ex: "2" } : {}) })}`} />
          )}
          {crowd && <CrowdBanner monde={crowd.top.monde[0]?.name} france={crowd.top.france[0]?.name} />}
          <JerseyTabs
            key={`${league?.code ?? "all"}-${initial}`}
            initial={initial}
            linkQuery={(() => { const p = new URLSearchParams({ ...(league ? { ligue: league.code } : {}), ...seasonQ }).toString(); return p ? `?${p}` : ""; })()}
            meId={user.id}
            published={published}
            rows={{ jaune: standingRows(standings, "total"), arc: standingRows(standings, "monde"), bleu: standingRows(standings, "france") }}
            help={{ jaune: tip("total", "Maillot jaune"), arc: tip("monde", "Maillot arc-en-ciel"), bleu: tip("france", "Maillot bleu") }}
            empty={<p className="muted" style={{ marginTop: 12 }}>Personne n&apos;a envoyé ses pronos.</p>}
          />
        </>
      )}
    </>
  );
}
