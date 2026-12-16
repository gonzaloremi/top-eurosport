import { headers } from "next/headers";
import { sql } from "@/lib/db";
import { createCampaignLink, renameCampaignLink } from "../actions";
import { CampaignLinkForm, CopyButton } from "../components/forms";

type Row = {
  id: number; slug: string; name: string; created_at: Date; last: Date | null;
  clicks: number; people: number; returning: number; clicks24: number; signups: number; played: number; names: string | null;
};
type Other = { source: string | null; signups: number; played: number };

const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)} %` : "–");
const when = (d: Date | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }) : "jamais";

/** Admin : liens de campagne nommés (/l/<slug>) avec clics → inscriptions → 1er prono. */
export async function CampaignSection() {
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const [links, others] = await Promise.all([
    sql<Row[]>`
      SELECT l.id, l.slug, l.name, l.created_at,
             (SELECT max(c.at) FROM link_clicks c WHERE c.link_id = l.id) AS last,
             (SELECT count(*) FROM link_clicks c WHERE c.link_id = l.id)::int AS clicks,
             (SELECT count(DISTINCT c.visitor) FROM link_clicks c WHERE c.link_id = l.id AND NOT c.known)::int AS people,
             (SELECT count(DISTINCT c.visitor) FROM link_clicks c WHERE c.link_id = l.id AND c.known)::int AS returning,
             (SELECT count(*) FROM link_clicks c WHERE c.link_id = l.id AND c.at > now() - interval '24 hours')::int AS clicks24,
             (SELECT count(*) FROM users u WHERE u.source = l.slug)::int AS signups,
             (SELECT count(*) FROM users u WHERE u.source = l.slug
                AND EXISTS (SELECT 1 FROM predictions p WHERE p.user_id = u.id))::int AS played,
             (SELECT string_agg(u.display_name, ', ' ORDER BY u.created_at DESC) FROM users u WHERE u.source = l.slug) AS names
      FROM campaign_links l ORDER BY l.created_at DESC`,
    sql<Other[]>`
      SELECT u.source, count(*)::int AS signups,
             count(*) FILTER (WHERE EXISTS (SELECT 1 FROM predictions p WHERE p.user_id = u.id))::int AS played
      FROM users u
      WHERE u.source IS NULL OR NOT EXISTS (SELECT 1 FROM campaign_links l WHERE l.slug = u.source)
      GROUP BY u.source ORDER BY signups DESC`,
  ]);
  const tot = links.reduce((t, l) => ({ people: t.people + l.people, signups: t.signups + l.signups }), { people: 0, signups: 0 });

  return (
    <details className="admin-fold" id="campagnes">
      <summary>
        <span className="grow">Liens de campagne</span>
        <span className="muted small">
          {links.length ? `${tot.signups} inscrit${tot.signups > 1 ? "s" : ""} · ${pct(tot.signups, tot.people)}` : "nouveau"}
        </span>
      </summary>
      <div className="campaigns">
        <p className="small muted">
          Un lien par publication : donne-lui un nom, colle-le dans le post. Chaque clic est compté (sans les robots
          d&apos;aperçu Facebook) et chaque inscription lui est attribuée, même si la personne s&apos;inscrit plus tard (30 jours).
        </p>
        <CampaignLinkForm action={createCampaignLink} base={base} />

        {links.map((l) => {
          const url = `${base}/l/${l.slug}`;
          return (
            <div key={l.id} className="camp">
              <div className="camp-head">
                <strong>{l.name}</strong>
                <span className="muted small">dernier clic : {when(l.last)}</span>
              </div>
              <div className="camp-url">
                <code>{url.replace(/^https?:\/\//, "")}</code>
                <CopyButton text={url} label="Copier" className="pill" />
              </div>
              <div className="funnel">
                <div><strong>{l.clicks}</strong><span>clics{l.clicks24 ? ` · ${l.clicks24} en 24 h` : ""}</span></div>
                <div><strong>{l.people}</strong><span>personnes</span></div>
                <div className="hl"><strong>{l.signups}</strong><span>inscrits · {pct(l.signups, l.people)}</span></div>
                <div><strong>{l.played}</strong><span>1er prono · {pct(l.played, l.signups)}</span></div>
              </div>
              {(l.returning > 0 || l.names) && (
                <p className="small muted">
                  {l.returning > 0 && <>+ {l.returning} joueur{l.returning > 1 ? "s" : ""} déjà inscrit{l.returning > 1 ? "s" : ""} a cliqué. </>}
                  {l.names && <>Inscrits : {l.names}</>}
                </p>
              )}
              <details className="camp-edit">
                <summary className="small muted">Renommer</summary>
                <form action={renameCampaignLink} className="add-league">
                  <input type="hidden" name="id" value={l.id} />
                  <input name="name" defaultValue={l.name} maxLength={80} required aria-label="Nouveau nom" />
                  <button className="btn dark">OK</button>
                </form>
              </details>
            </div>
          );
        })}

        {others.length > 0 && (
          <>
            <h3 className="small" style={{ marginTop: 14 }}>Inscrits sans lien de campagne</h3>
            <div className="active-list"><table>
              <thead><tr><th>Provenance</th><th>Inscrits</th><th>1er prono</th></tr></thead>
              <tbody>
                {others.map((o) => (
                  <tr key={o.source ?? "-"}>
                    <td>{o.source ? `?src=${o.source}` : "Direct / invitation de ligue"}</td>
                    <td>{o.signups}</td>
                    <td>{o.played} · {pct(o.played, o.signups)}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </>
        )}
      </div>
    </details>
  );
}
