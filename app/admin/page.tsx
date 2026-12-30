import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allAthletes, makeResolver, similarTo, toLite } from "@/lib/athletes";
import { getResults } from "@/lib/data";
import { currentSeason } from "@/lib/season";
import { flag, genderLabel, search } from "@/lib/search";
import { adminAddMember, adminDeleteUser, adminResetLink, adminRemoveMember, editAthlete, linkLegacy, mergeAthlete, proposeAthlete, rotateAnalyticsToken, saveResults, setAdmin } from "../actions";
import { ActivitySection } from "./activity";
import { CampaignSection } from "./campaigns";
import { AdminAddMemberForm, AdminResetForm, ConfirmButton, TokenForm, Top10Form } from "../components/forms";

export default async function Admin({ searchParams }: { searchParams: Promise<{ saison?: string; vue?: string; actifs?: string }> }) {
  const me = await requireAdmin();
  const now = currentSeason();
  const { saison, vue, actifs } = await searchParams;
  const showLeagues = vue === "ligues";
  const season = Number(saison) || now;
  const [results, athletes, users, legacyRows, leagues] = await Promise.all([
    getResults(season),
    allAthletes(),
    sql<{ id: number; display_name: string; email: string | null; is_admin: boolean; picks: number; leagues: { id: number; name: string; code: string }[] }[]>`
      SELECT u.id, u.display_name, u.email, u.is_admin,
             (SELECT count(*)::int FROM predictions p WHERE p.user_id = u.id
                AND p.season = ${now} AND p.position <= 10) AS picks,
             COALESCE((SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'code', l.code) ORDER BY l.name)
                       FROM league_members m JOIN leagues l ON l.id = m.league_id WHERE m.user_id = u.id), '[]') AS leagues
      FROM users u ORDER BY u.created_at`,
    sql<{ athlete: string; n: number; users: string }[]>`
      SELECT p.athlete, count(*)::int AS n, string_agg(DISTINCT u.display_name, ', ') AS users
      FROM predictions p JOIN users u ON u.id = p.user_id
      WHERE p.athlete_id IS NULL GROUP BY p.athlete ORDER BY n DESC`,
    sql<{ id: number; name: string; code: string; owner: string | null; created_at: Date; members: { name: string; picks: number }[] }[]>`
      SELECT l.id, l.name, l.code, l.created_at, o.display_name AS owner,
             COALESCE((SELECT json_agg(json_build_object('name', u.display_name, 'picks',
                         (SELECT count(*) FROM predictions p WHERE p.user_id = u.id AND p.season = ${now} AND p.position <= 10))
                       ORDER BY m.joined_at)
                       FROM league_members m JOIN users u ON u.id = m.user_id WHERE m.league_id = l.id), '[]') AS members
      FROM leagues l LEFT JOIN users o ON o.id = l.owner_id
      ORDER BY (SELECT count(*) FROM league_members m WHERE m.league_id = l.id) DESC, l.created_at`
  ]);
  const leagueAvg = leagues.length
    ? (leagues.reduce((t, l) => t + l.members.length, 0) / leagues.length).toLocaleString("fr-FR", { maximumFractionDigits: 1 })
    : "0";
  const leagueMax = leagues.reduce<(typeof leagues)[number] | null>((best, l) => (!best || l.members.length > best.members.length ? l : best), null);
  const lite = athletes.map(toLite);
  const resolve = makeResolver(athletes);
  const legacy = legacyRows.filter((r) => !resolve(r.athlete));
  const pending = athletes.filter((a) => a.status === "pending");
  const todo = pending.length + legacy.length;
  const sportsList = [...new Set(athletes.map((a) => a.sport))].sort((a, b) => a.localeCompare(b, "fr"));

  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <div>
          <div className="kicker">Espace admin</div>
          <h1>Revue & résultats</h1>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <Link href="/admin/top-joueurs" className="pill">🏆 Top 10 des joueurs</Link>
          <Link href="/admin/catalogue" className="pill">📚 Catalogue ({athletes.length})</Link>
        </div>
      </div>

      <ActivitySection list={actifs === "jour" || actifs === "semaine" ? actifs : undefined} />
      <CampaignSection />

      <details className="admin-fold" open={todo > 0}>
        <summary>
          <span className="grow">À vérifier</span>
          <span className={`chip ${todo ? "wait" : "ok"}`}>{todo || "✔"}</span>
        </summary>
      <section id="revue" className={`game ${todo ? "theme-yellow" : "theme-pitch"}`}>
        <div className="art" style={{ minHeight: 0 }}>
          <div className="kicker">À vérifier</div>
          <h2 style={{ fontSize: "2.2rem" }}>
            {todo ? `${todo} élément${todo > 1 ? "s" : ""} à revoir` : "Tout est propre ✔"}
          </h2>
          <p style={{ marginTop: 6 }}>Ajouts des joueurs et noms non reconnus.</p>

          {pending.map((a) => {
            const similar = similarTo(a, athletes);
            return (
              <div key={a.id} className="review-item">
                <div className="grow">
                  <strong>
                    {flag(a.country.trim())} {a.display_name}
                  </strong>{" "}
                  <span className="small">
                    · {a.sport} · {genderLabel(a.gender)}
                  </span>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  {similar.map((b) => (
                    <form key={b.id} action={mergeAthlete}>
                      <input type="hidden" name="from" value={a.id} />
                      <input type="hidden" name="to" value={b.id} />
                      <button className="btn ghost" title={`Fusionner dans ${b.display_name} (${b.sport})`}>
                        = {b.display_name}
                      </button>
                    </form>
                  ))}
                  <form action={editAthlete} className="inline">
                    <input type="hidden" name="id" value={a.id} />
                    <input name="first_name" defaultValue={a.first_name} placeholder="Prénom" aria-label="Prénom" />
                    <input name="last_name" defaultValue={a.last_name} placeholder="Nom" aria-label="Nom" required />
                    <button className="btn dark">✔ Valider</button>
                  </form>
                </div>
              </div>
            );
          })}

          {legacy.map((r) => {
            const guesses = search(lite, r.athlete, { limit: 3 });
            return (
              <div key={r.athlete} className="review-item">
                <div className="grow">
                  <strong>⚠️ « {r.athlete} »</strong>{" "}
                  <span className="small">· saisi à la main</span>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  {guesses.map((g) => (
                    <form key={g.id} action={linkLegacy}>
                      <input type="hidden" name="text" value={r.athlete} />
                      <input type="hidden" name="athlete_id" value={g.id} />
                      <button className="btn ghost">→ {flag(g.c)} {g.n}</button>
                    </form>
                  ))}
                  <form action={linkLegacy} className="inline">
                    <input type="hidden" name="text" value={r.athlete} />
                    <select name="athlete_id" required defaultValue="">
                      <option value="" disabled>Autre athlète…</option>
                      {sportsList.map((sp) => (
                        <optgroup key={sp} label={sp}>
                          {athletes.filter((x) => x.sport === sp).map((x) => (
                            <option key={x.id} value={x.id}>{x.display_name}</option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <button className="btn ghost">OK</button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      </section>
      </details>

      <details className="admin-fold" open={!!vue} id="joueurs-f">
        <summary>
          <span className="grow">Joueurs & ligues</span>
          <span className="muted small">{users.length} compte{users.length > 1 ? "s" : ""} · {leagues.length} ligue{leagues.length > 1 ? "s" : ""}</span>
        </summary>
      <section className="card" id="joueurs">
        <nav className="season-switch" style={{ marginBottom: 12 }}>
          <Link href={`/admin?${new URLSearchParams(saison ? { saison } : {})}#joueurs`} className={!showLeagues ? "active" : ""}>
            Joueurs · {users.length}
          </Link>
          <Link href={`/admin?${new URLSearchParams({ ...(saison ? { saison } : {}), vue: "ligues" })}#joueurs`} className={showLeagues ? "active" : ""}>
            Ligues · {leagues.length}
          </Link>
        </nav>
        {showLeagues ? (
          <>
            <div className="kicker">
              {leagues.length} ligue{leagues.length > 1 ? "s" : ""} · {leagueAvg} joueurs en moyenne · max {leagueMax?.members.length ?? 0}
              {leagueMax ? ` (${leagueMax.name})` : ""}
            </div>
            <ul className="list-plain" style={{ marginTop: 10 }}>
              {leagues.map((l) => (
                <li key={l.id} style={{ flexWrap: "wrap", alignItems: "flex-start" }}>
                  <div style={{ minWidth: 160, flex: 1 }}>
                    <strong>{l.name}</strong> <span className="chip">{l.code}</span>
                    <div className="small muted">
                      {l.members.length} joueur{l.members.length > 1 ? "s" : ""} · {l.members.filter((m) => m.picks >= 20).length} complet{l.members.filter((m) => m.picks >= 20).length > 1 ? "s" : ""}
                      {l.owner ? ` · créée par ${l.owner}` : ""} · {new Date(l.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                    </div>
                    <div className="small" style={{ marginTop: 4 }}>
                      {l.members.map((m) => `${m.name} (${m.picks}/20)`).join(" · ")}
                    </div>
                  </div>
                  <Link href={`/ligue/${l.code}`} className="btn ghost">Voir</Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
        <>
        <div className="kicker">
          {users.length} comptes · {users.filter((u) => u.picks > 0).length} activés ·{" "}
          {users.filter((u) => u.picks === 20).length} complet{users.filter((u) => u.picks === 20).length > 1 ? "s" : ""}
        </div>
        <div className="player-list">
          {users.map((u) => (
            <details key={u.id} className="player-row">
              <summary>
                <span className="grow">
                  <strong>{u.display_name}</strong> {u.is_admin && <span className="chip ok">admin</span>}
                </span>
                <span className={`chip ${u.picks === 20 ? "ok" : u.picks ? "wait" : "zero"}`}>{u.picks === 20 ? "✔ 20/20" : `${u.picks}/20`}</span>
                <span className="muted small nowrap">{u.leagues.length} ligue{u.leagues.length > 1 ? "s" : ""}</span>
              </summary>
              <div className="player-detail">
                <div className="small muted">{u.email ?? "pas d'e-mail"}</div>
                <div className="small" style={{ fontWeight: 700, marginTop: 10 }}>Ligues</div>
                <div className="row" style={{ gap: 6, marginTop: 6 }}>
                  {u.leagues.map((l) => (
                    <form key={l.id} action={adminRemoveMember} className="league-chip">
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="leagueId" value={l.id} />
                      <span>{l.name}</span>
                      <ConfirmButton className="chip-x" message={`Retirer ${u.display_name} de « ${l.name} » ?`}>✕</ConfirmButton>
                    </form>
                  ))}
                  {u.leagues.length === 0 && <span className="small muted">aucune ligue</span>}
                </div>
                <AdminAddMemberForm
                  action={adminAddMember}
                  userId={u.id}
                  leagues={leagues.filter((l) => !u.leagues.some((x) => x.id === l.id)).map((l) => ({ code: l.code, name: l.name }))}
                />
                {u.id !== me.id && (
                  <div className="row" style={{ gap: 6, marginTop: 12 }}>
                    <AdminResetForm action={adminResetLink} userId={u.id} />
                    <form action={setAdmin}>
                      <input type="hidden" name="userId" value={u.id} />
                      <input type="hidden" name="value" value={u.is_admin ? "0" : "1"} />
                      <button className="btn ghost">{u.is_admin ? "Retirer admin" : "Rendre admin"}</button>
                    </form>
                    <form action={adminDeleteUser}>
                      <input type="hidden" name="userId" value={u.id} />
                      <ConfirmButton className="btn ghost danger-text" message={`Supprimer définitivement le compte « ${u.display_name} » et ses pronos ?`}>
                        Supprimer
                      </ConfirmButton>
                    </form>
                  </div>
                )}
              </div>
            </details>
          ))}
        </div>
        </>
        )}
      </section>
      </details>

      <details className="admin-fold" open={!!saison}>
        <summary>
          <span className="grow">Tops 10 officiels</span>
          <span className="muted small">{season}</span>
        </summary>
      <div className="section-title">
        <div>
          <div className="kicker">Verdict Eurosport</div>
          <h2 style={{ fontSize: "2.2rem" }}>Tops 10 officiels</h2>
        </div>
        <nav className="season-switch">
          {[now - 2, now - 1, now].map((s) => (
            <Link key={s} href={`/admin?saison=${s}`} className={s === season ? "active" : ""}>
              {s}
            </Link>
          ))}
        </nav>
      </div>
      <Top10Form
        key={season}
        action={saveResults}
        propose={proposeAthlete}
        initial={results}
        catalogue={lite}
        submitLabel={`Enregistrer les tops 10 officiels ${season}`}
        hidden={{ season }}
      />
      </details>

      <details className="admin-fold">
        <summary>
          <span className="grow">Accès analytique</span>
        </summary>
      <section className="card" style={{ marginTop: 22 }}>
        <div className="kicker">API lecture seule · /api/analytics</div>
        <h2 style={{ marginBottom: 6 }}>Accès analytique</h2>
        <p className="muted small" style={{ marginBottom: 12 }}>
          Permet d&apos;interroger la base en SQL (vues sans mots de passe, transaction en lecture seule).
          Générer un nouveau jeton révoque le précédent.
        </p>
        <TokenForm action={rotateAnalyticsToken} />
      </section>
      </details>



    </>
  );
}
