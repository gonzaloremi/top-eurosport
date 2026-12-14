import Link from "next/link";
import { sql } from "@/lib/db";

type Day = { day: string; dau: number; measured: boolean; visits: number; app: number };

const VIA: Record<string, string> = { app: "App installée", mobile: "Navigateur mobile", integre: "Messenger / Facebook / Insta", ordi: "Ordinateur" };
const VIA_SHORT: Record<string, string> = { app: "📲 App", mobile: "Mobile", integre: "Messenger & co", ordi: "Ordi", estime: "estimé" };
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)} %` : "–");
const shortDate = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

/** Admin : joueurs actifs (DAU / WAU / MAU), visites, rétention, canaux et ligues actives. */
type Active = { name: string; via: string; days: number; visits: number; last: Date | null; measured: boolean };

const time = (d: Date | null) =>
  d ? new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }) : "";
const dayTime = (d: Date | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }) : "";

export async function ActivitySection({ list }: { list?: "jour" | "semaine" }) {
  // Listing des joueurs actifs (aujourd'hui ou sur 7 jours), ouvert en cliquant sur le chiffre
  const span = list === "semaine" ? 7 : 1;
  const actives = list
    ? await sql<Active[]>`
        SELECT u.display_name AS name,
               coalesce((array_agg(a.via ORDER BY a.measured DESC, a.day DESC))[1], '') AS via,
               count(DISTINCT a.day)::int AS days,
               coalesce(sum(a.visits), 0)::int AS visits,
               (SELECT max(d.last_at) FROM user_days d WHERE d.user_id = u.id) AS last,
               bool_or(a.measured) AS measured
        FROM activity_days a JOIN users u ON u.id = a.user_id
        WHERE a.day > (now() AT TIME ZONE 'Europe/Paris')::date - ${span}::int
        GROUP BY u.id, u.display_name
        ORDER BY last DESC NULLS LAST, u.display_name`
    : [];
  const [days, [k], vias, ret, leagues] = await Promise.all([
    sql<Day[]>`
      WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Paris')::date AS t)
      SELECT to_char(g.d, 'YYYY-MM-DD') AS day,
             count(DISTINCT a.user_id)::int AS dau,
             coalesce(bool_or(a.measured), false) AS measured,
             coalesce(sum(a.visits), 0)::int AS visits,
             count(DISTINCT a.user_id) FILTER (WHERE a.via = 'app')::int AS app
      FROM today, generate_series(today.t - 29, today.t, interval '1 day') g(d)
      LEFT JOIN activity_days a ON a.day = g.d::date
      GROUP BY g.d ORDER BY g.d`,
    sql<{ dau: number; yday: number; wau: number; mau: number; visits: number; players: number; since: string | null }[]>`
      WITH t AS (SELECT (now() AT TIME ZONE 'Europe/Paris')::date AS t)
      SELECT count(DISTINCT user_id) FILTER (WHERE day = t)::int AS dau,
             count(DISTINCT user_id) FILTER (WHERE day = t - 1)::int AS yday,
             count(DISTINCT user_id) FILTER (WHERE day > t - 7)::int AS wau,
             count(DISTINCT user_id) FILTER (WHERE day > t - 30)::int AS mau,
             coalesce(sum(visits) FILTER (WHERE day = t), 0)::int AS visits,
             (SELECT count(*)::int FROM users) AS players,
             (SELECT to_char(min(day), 'YYYY-MM-DD') FROM user_days) AS since
      FROM activity_days, t`,
    sql<{ via: string; n: number }[]>`
      SELECT via, count(DISTINCT user_id)::int AS n FROM user_days
      WHERE day > (now() AT TIME ZONE 'Europe/Paris')::date - 7 GROUP BY via ORDER BY n DESC`,
    sql<{ base1: number; d1: number; base7: number; d7: number }[]>`
      WITH t AS (SELECT (now() AT TIME ZONE 'Europe/Paris')::date AS t),
      u AS (SELECT id, (created_at AT TIME ZONE 'Europe/Paris')::date AS d0 FROM users)
      SELECT count(*) FILTER (WHERE d0 <= t - 1)::int AS base1,
             count(*) FILTER (WHERE d0 <= t - 1 AND EXISTS (SELECT 1 FROM activity_days a WHERE a.user_id = u.id AND a.day = d0 + 1))::int AS d1,
             count(*) FILTER (WHERE d0 <= t - 7)::int AS base7,
             count(*) FILTER (WHERE d0 <= t - 7 AND EXISTS (SELECT 1 FROM activity_days a WHERE a.user_id = u.id AND a.day BETWEEN d0 + 1 AND d0 + 7))::int AS d7
      FROM u, t`,
    sql<{ name: string; members: number; active: number }[]>`
      SELECT l.name, count(DISTINCT m.user_id)::int AS members,
             count(DISTINCT a.user_id)::int AS active
      FROM leagues l JOIN league_members m ON m.league_id = l.id
      LEFT JOIN activity_days a ON a.user_id = m.user_id AND a.day > (now() AT TIME ZONE 'Europe/Paris')::date - 7
      GROUP BY l.id, l.name ORDER BY active DESC, members DESC LIMIT 8`,
  ]);
  const [r] = ret;
  const max = Math.max(1, ...days.map((d) => d.dau));
  const measuredWau = vias.reduce((t, v) => t + v.n, 0);
  const hasEstimated = days.some((d) => !d.measured && d.dau > 0);

  return (
    <details className="admin-fold" id="activite" open={!!list}>
      <summary>
        <span className="grow">Activité</span>
        <span className="muted small">
          {k.dau} actif{k.dau > 1 ? "s" : ""} aujourd&apos;hui · {k.wau} sur 7 j
        </span>
      </summary>
      <div className="activity">
        <div className="kpis">
          <Link href={list === "jour" ? "/admin#activite" : "/admin?actifs=jour#activite"} scroll={false}
            className={`kpi link ${list === "jour" ? "on" : ""}`}>
            <span>Aujourd&apos;hui ›</span><strong>{k.dau}</strong><small>hier : {k.yday}</small>
          </Link>
          <Link href={list === "semaine" ? "/admin#activite" : "/admin?actifs=semaine#activite"} scroll={false}
            className={`kpi link ${list === "semaine" ? "on" : ""}`}>
            <span>7 derniers jours ›</span><strong>{k.wau}</strong><small>{pct(k.wau, k.players)} des {k.players} inscrits</small>
          </Link>
          <div className="kpi"><span>30 derniers jours</span><strong>{k.mau}</strong><small>DAU/MAU : {pct(k.dau, k.mau)}</small></div>
          <div className="kpi"><span>Visites aujourd&apos;hui</span><strong>{k.visits}</strong><small>{k.dau ? (k.visits / k.dau).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "–"} par actif</small></div>
        </div>

        {list && (
          <div className="active-list">
            <div className="chart-head">
              <strong>
                {list === "jour" ? "Actifs aujourd'hui" : "Actifs sur 7 jours"} · {actives.length}
              </strong>
              <Link href="/admin#activite" scroll={false} className="muted small">Fermer ✕</Link>
            </div>
            {actives.length === 0 ? (
              <p className="muted small">Personne pour l&apos;instant.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Joueur</th>
                    <th>Canal</th>
                    {list === "semaine" && <th>Jours</th>}
                    <th>Visites</th>
                    <th>Dernière visite</th>
                  </tr>
                </thead>
                <tbody>
                  {actives.map((a) => (
                    <tr key={a.name}>
                      <td><b>{a.name}</b></td>
                      <td className="muted">{VIA_SHORT[a.via] ?? a.via}</td>
                      {list === "semaine" && <td>{a.days}</td>}
                      <td>{a.measured ? a.visits : "–"}</td>
                      <td className="muted">{list === "jour" ? time(a.last) : dayTime(a.last)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        <div className="chart-head">
          <strong>Joueurs actifs par jour</strong>
          {hasEstimated && (
            <span className="legend">
              <span><i className="sw" /> mesuré</span>
              <span><i className="sw est" /> estimé d&apos;après les actions</span>
            </span>
          )}
        </div>
        <div className="bars" role="img" aria-label={`Joueurs actifs par jour sur 30 jours, maximum ${max}`}>
          <span className="ymax">{max}</span>
          {days.map((d, i) => (
            <div key={d.day} className="col" tabIndex={0}
              data-tip={`${shortDate(d.day)} · ${d.dau} actif${d.dau > 1 ? "s" : ""}${d.measured ? ` · ${d.visits} visite${d.visits > 1 ? "s" : ""}` : d.dau ? " (estimé)" : ""}`}>
              {d.dau > 0 && <span className={`bar ${d.measured ? "" : "est"}`} style={{ height: `${(100 * d.dau) / max}%` }} />}
              {(i % 7 === 2 || i === days.length - 1) && <span className="x">{i === days.length - 1 ? "auj." : shortDate(d.day)}</span>}
            </div>
          ))}
        </div>
        <details className="table-view">
          <summary className="muted small">Voir le tableau</summary>
          <table>
            <thead><tr><th>Jour</th><th>Actifs</th><th>Visites</th><th>Via l&apos;app</th></tr></thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day}><td>{shortDate(d.day)}{d.measured || !d.dau ? "" : " *"}</td><td>{d.dau}</td><td>{d.measured ? d.visits : "–"}</td><td>{d.measured ? d.app : "–"}</td></tr>
              ))}
            </tbody>
          </table>
          {hasEstimated && <p className="muted small">* estimé d&apos;après les actions (inscription, pronos, ligues).</p>}
        </details>

        <div className="grid2 act-grid">
          <div>
            <strong>Rétention</strong>
            <ul className="list-plain">
              <li>Revenus le lendemain (J+1) <b>{pct(r.d1, r.base1)}</b> <span className="muted small">({r.d1}/{r.base1})</span></li>
              <li>Revenus sous 7 jours <b>{pct(r.d7, r.base7)}</b> <span className="muted small">({r.d7}/{r.base7})</span></li>
            </ul>
            <strong>Par où ils viennent · 7 j</strong>
            <ul className="list-plain">
              {vias.length === 0 && <li className="muted small">Pas encore de visite mesurée.</li>}
              {vias.map((v) => (
                <li key={v.via}>{VIA[v.via] ?? v.via} <b>{v.n}</b> <span className="muted small">({pct(v.n, measuredWau)})</span></li>
              ))}
            </ul>
          </div>
          <div>
            <strong>Ligues les plus actives · 7 j</strong>
            <ul className="list-plain">
              {leagues.length === 0 && <li className="muted small">Aucune ligue.</li>}
              {leagues.map((l) => (
                <li key={l.name}>{l.name} <b>{l.active}/{l.members}</b> <span className="muted small">actifs</span></li>
              ))}
            </ul>
          </div>
        </div>
        <p className="muted small" style={{ margin: "10px 0 0" }}>
          {k.since ? `Visites mesurées depuis le ${shortDate(k.since)} ;` : "La mesure des visites démarre avec cette version ;"} avant : jours estimés d&apos;après les actions. Données aussi dans l&apos;API analytique (vue <code>activity</code>).
        </p>
      </div>
    </details>
  );
}
