import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { computeStandings, getLeague, getMembers, getOnboarding, hasResults, onboardingNext, standingsVisible } from "@/lib/data";
import { isMobileRequest } from "@/lib/device";
import { currentSeason, isLocked, timeLeft } from "@/lib/season";
import { rankBy, type Standing } from "@/lib/scoring";
import { leaveLeague, markInvited } from "../../actions";
import { ConfirmButton, CopyButton } from "../../components/forms";
import { Jersey } from "../../components/jersey";
import { JerseyCard, YellowJersey } from "../../components/standings";
import { InfoTip } from "../../components/info-tip";
import { JerseysHelp } from "../../components/jersey-help";
import { HiddenRange, RevealLink, withHiddenRanges } from "../../components/reveal-board";
import { LEAGUE_HISTORY } from "@/lib/league-history";


export default async function LeaguePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ saison?: string }>;
}) {
  const user = await requireUser();
  const { code } = await params;
  const league = await getLeague(code);
  if (!league) notFound();
  const members = await getMembers(league.id);
  // l'admin peut consulter toutes les ligues sans les rejoindre
  const isMember = members.some((m) => m.id === user.id);
  // checklist : tant que le créateur n'a invité personne, le bouton Inviter s'illumine
  const onb = league.owner_id === user.id && !isLocked(currentSeason()) ? await getOnboarding(user.id, currentSeason()) : null;
  const inviteSpot = !!onb && onboardingNext(onb, await isMobileRequest()) === "invite";
  if (!isMember && !user.is_admin) redirect(`/rejoindre/${league.code}`);

  const now = currentSeason();
  const seasonRows = await sql`
    SELECT DISTINCT season FROM predictions WHERE user_id = ANY(${members.map((m) => m.id)})`;
  const seasons = [...new Set([now, ...seasonRows.map((r) => r.season as number)])]
    .filter((s) => s <= now)
    .sort((a, b) => b - a);
  const { saison } = await searchParams;
  const season = saison && seasons.includes(Number(saison)) ? Number(saison) : now;
  const locked = await standingsVisible(season);

  const { standings, details, results, preds, reveal } = await computeStandings(members, season, user.id);
  // nombre d'athlètes choisis dans les deux tops (hors brouillon)
  const filled = (id: number) => {
    const p = preds.get(id);
    return p ? p.monde.slice(0, 10).filter((x) => x.name).length + p.france.slice(0, 10).filter((x) => x.name).length : 0;
  };
  const published = hasResults(results);

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const invite = `Rejoins ma ligue « ${league.name} » pour deviner les tops 10 de l'année ! Code : ${league.code} — ${origin}/rejoindre/${league.code}`;

  return (
    <>
      <section className="game theme-night dots">
        <div className="art" style={{ minHeight: 0 }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 18 }}>
            <div>
              <div className="kicker">
                Ligue privée · saison {season}{" "}
                <InfoTip label="Comment ça marche" kicker="Comment ça marche" title="Les 3 maillots">
                  <JerseysHelp />
                </InfoTip>
              </div>
              <h1 style={{ marginTop: 6 }}>{league.name}</h1>
              <p className="muted" style={{ marginTop: 8 }}>
                {members.length} joueur{members.length > 1 ? "s" : ""} · {standings.filter((x) => filled(x.userId) === 20).length} complet{standings.filter((x) => filled(x.userId) === 20).length > 1 ? "s" : ""}
              </p>
            </div>
            <div className="code-tiles" aria-label={`Code ${league.code}`}>
              {league.code.split("").map((c, i) => <span key={i}>{c}</span>)}
            </div>
          </div>
        </div>
        <div className="bar">
          {seasons.length > 1 ? (
            <nav className="season-switch grow">
              {seasons.map((s) => (
                <Link key={s} href={`/ligue/${league.code}?saison=${s}`} className={s === season ? "active" : ""}>
                  {s}
                </Link>
              ))}
            </nav>
          ) : (
            <div className="grow sub">Partage le code</div>
          )}
          <CopyButton text={invite} label="📨 Inviter" onUse={markInvited} className={`btn ${inviteSpot ? "spotlight" : ""}`} />
        </div>
      </section>

      {!locked ? (
        <section className="card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div>
              <div className="kicker">Pronostics en cours</div>
              <h2 style={{ fontSize: "2rem" }}>Clôture dans {timeLeft(season)}</h2>
              <p className="muted small">Les pronos de chacun sont dévoilés à la clôture.</p>
            </div>
            <Link href="/pronos" className="btn blue">Mes pronos</Link>
          </div>
          <ul className="list-plain" style={{ marginTop: 14 }}>
            {standings.map((s) => (
              <li key={s.userId}>
                <strong>
                  {s.name}
                  {s.userId === user.id && <span className="muted"> (moi)</span>}
                </strong>
                {filled(s.userId) === 20 ? (
                  <span className="chip ok">✔ Complet</span>
                ) : (
                  <span className={`chip ${filled(s.userId) ? "wait" : "zero"}`}>{filled(s.userId)}/20</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          {!published ? (
            <p className="alert ok" style={{ marginBottom: 22 }}>
              🔒 Pronos fermés · Eurosport dévoile son top 10 place par place : le classement et les pronos de chacun se
              dévoileront au même rythme.
            </p>
          ) : (
            <RevealLink reveal={reveal} season={season} />
          )}

          <YellowJersey standings={standings} meId={user.id} published={published} linkQuery={`?ligue=${league.code}${season !== now ? `&saison=${season}` : ""}`} />

          <div className="grid2">
            <JerseyCard k="monde" title="Maillot Arc-en-ciel" sub="Top 10 Monde" theme="theme-rainbow" variant="rainbow" standings={standings} meId={user.id} published={published} linkQuery={`?ligue=${league.code}${season !== now ? `&saison=${season}` : ""}`} />
            <JerseyCard k="france" title="Maillot Bleu" sub="Top 10 France" theme="theme-blue" variant="blue" standings={standings} meId={user.id} published={published} linkQuery={`?ligue=${league.code}${season !== now ? `&saison=${season}` : ""}`} />
          </div>

          <section className="card">
            <div className="kicker">Qui a dit quoi</div>
            <h2>Les pronos de chacun</h2>
            <p className="muted small" style={{ marginTop: 6 }}>
              <span className="pts pts-3">3</span> bonne place · <span className="pts pts-1">1</span> dans le top 10 mais mal placé
              {!reveal.complete && <> · <span className="pts pts-wait">?</span> peut encore apparaître plus haut</>}
            </p>
            {!reveal.complete && (
              <p className="muted small" style={{ marginTop: 4 }}>
                🔒 Les pronos se dévoilent place par place, en même temps que le verdict Eurosport.
              </p>
            )}
            {standings.map((s) => {
              const d = details.get(s.userId)!;
              return (
                <details key={s.userId} className="player" open={s.userId === user.id}>
                  <summary>
                    {s.name}
                    {published && s.submitted && <span className="chip ok">{s.total} pt{s.total > 1 ? "s" : ""}</span>}
                    {!s.submitted && <span className="chip wait">pas de prono</span>}
                  </summary>
                  {s.submitted && (
                    <div className="picks">
                      {(["monde", "france"] as const).map((c) => (
                        <div key={c}>
                          <div className="row" style={{ gap: 8 }}>
                            <Jersey variant={c === "monde" ? "rainbow" : "blue"} size={26} />
                            <strong>{c === "monde" ? "Monde" : "France"}</strong>
                            {published && <span className="muted small">· {d[c].total} pt{d[c].total > 1 ? "s" : ""}</span>}
                          </div>
                          {d[c].revealed === 0 && s.userId !== user.id ? (
                            <p className="muted small reveal-wait">🔒 Dévoilé avec le top 10 {c === "monde" ? "Monde" : "France"}</p>
                          ) : (
                            <ol>
                              {withHiddenRanges(d[c].details, (p) => p.hidden && s.userId !== user.id).map((g) =>
                                g.kind === "range" ? (
                                  <HiddenRange key={`r${g.from}`} from={g.from} to={g.to} label="🔒 dévoilé avec le top officiel" />
                                ) : (
                                  <li key={g.item.position} className={g.item.hidden ? "locked-pick" : ""}>
                                    <span className="grow">{g.item.athlete || <span className="muted">—</span>}</span>
                                    {!g.item.hidden && g.item.athlete &&
                                      (g.item.pending ? <span className="pts pts-wait" title="Peut encore apparaître plus haut">?</span>
                                        : <span className={`pts pts-${g.item.points}`}>{g.item.points}</span>)}
                                  </li>
                                )
                              )}
                            </ol>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              );
            })}
          </section>
        </>
      )}

      {(LEAGUE_HISTORY[league.code] ?? []).map((h) => (
        <section key={h.season} style={{ marginTop: 8 }}>
          <div className="section-title">
            <h2 style={{ fontSize: "2rem" }}>Palmarès {h.season}</h2>
            <span className="kicker">édition Excel</span>
          </div>
          <div className="grid3">
            {(
              [
                ["Maillot Jaune", "yellow", h.jaune, "theme-yellow"],
                ["Arc-en-ciel", "rainbow", h.arc, "theme-rainbow"],
                ["Maillot Bleu", "blue", h.bleu, "theme-blue"],
              ] as const
            ).map(([title, sw, list, theme]) => (
              <div key={title} className={`game ${theme}`}>
                {sw === "rainbow" && <div className="rainbow-band" />}
                <div className="art" style={{ minHeight: 0 }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <h2>{title}</h2>
                    <Jersey variant={sw} size={44} tilt={-8} />
                  </div>
                  <ol className="standings" style={{ marginTop: 8 }}>
                    {list.map(([n, pts], i) => (
                      <li key={n}>
                        <span className={`medal ${i < 3 ? `m${i + 1}` : ""}`}>{i + 1}</span>
                        <span className="who">{n}</span>
                        <span className="score">{pts}<small>pts</small></span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}

      {isMember && (
      <form action={leaveLeague} style={{ textAlign: "center", marginTop: 8 }}>
        <input type="hidden" name="code" value={league.code} />
        <ConfirmButton message="Quitter cette ligue ?">Quitter la ligue</ConfirmButton>
      </form>
      )}
    </>
  );
}

