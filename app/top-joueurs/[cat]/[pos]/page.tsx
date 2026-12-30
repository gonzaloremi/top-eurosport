import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { crowdPoints, crowdTop } from "@/lib/crowd";
import { getResults } from "@/lib/data";
import { currentSeason, isLocked, type Category } from "@/lib/season";
import { flag } from "@/lib/search";
import { Pane } from "../../../components/pane";

export const dynamic = "force-dynamic";
const place = (n: number) => (n === 1 ? "1re" : `${n}e`);
const label = (c: Category) => (c === "monde" ? "Monde" : "France");

/** Récap d'une place du top 10 des joueurs : même format que les révélations Eurosport. */
export default async function CrowdRecap({ params }: { params: Promise<{ cat: string; pos: string }> }) {
  await requireUser();
  const { cat, pos: rawPos } = await params;
  const c = cat === "monde" || cat === "france" ? (cat as Category) : null;
  const pos = Number(rawPos);
  const season = currentSeason();
  if (!c || !Number.isInteger(pos) || pos < 1 || pos > 10 || !isLocked(season)) notFound();

  const { players, top } = await crowdTop(season);
  const row = top[c][pos - 1];
  if (!row) notFound();

  const preds = await sql<{ user_id: number; position: number; athlete: string; athlete_id: number | null; name: string }[]>`
    SELECT p.user_id, p.position, p.athlete, p.athlete_id, u.display_name AS name
    FROM predictions p JOIN users u ON u.id = p.user_id
    WHERE p.season = ${season} AND p.category = ${c} AND p.position <= 10 AND trim(p.athlete) <> ''
    ORDER BY u.display_name`;
  const had = preds.filter((p) => (row.id ? p.athlete_id === row.id : !p.athlete_id && p.athlete.trim().toLowerCase() === row.key));
  const hadIds = new Set(had.map((p) => p.user_id));
  const missing = [...new Map(preds.map((p) => [p.user_id, p.name])).entries()].filter(([id]) => !hadIds.has(id)).map(([, n]) => n);
  const byPos = Array.from({ length: 10 }, (_, i) => ({ pos: i + 1, names: had.filter((p) => p.position === i + 1).map((p) => p.name) }));
  const maxCount = Math.max(1, ...byPos.map((r) => r.names.length));

  // verdict Eurosport pour cet athlète
  const results = await getResults(season);
  const official = row.id ? results[c].findIndex((s) => s.id === row.id || s.also?.id === row.id) + 1 : 0;

  const prev = pos < 10 ? pos + 1 : null; // ordre de révélation : 10 → 1
  const next = pos > 1 ? pos - 1 : null;

  return (
    <>
      <Link href={`/top-joueurs?top=${c}`} className="back-link back-btn"><span aria-hidden>←</span> Top 10 des joueurs</Link>

      <Pane tone={c === "monde" ? "arc" : "bleu"} className="recap-hero">
        <div className="rh-top">
          <span className={`rh-place ${pos <= 3 ? `m${pos}` : ""}`}>{place(pos)}</span>
          <span className="rh-cat">Top des joueurs · {label(c)}</span>
        </div>
        <div className="rh-who">
          <span className="rh-flag">{flag(row.country || (c === "france" ? "FR" : ""))}</span>
          <div style={{ minWidth: 0 }}>
            <h1>{row.name}</h1>
            {row.sport && <p>{row.sport}</p>}
          </div>
        </div>
        <div className="rh-stats">
          <div><strong>{row.pts}</strong><span>points cumulés</span></div>
          <div><strong>{row.voters}</strong><span>joueur{row.voters > 1 ? "s" : ""} sur {players[c]} l&apos;avai{row.voters > 1 ? "ent" : "t"}</span></div>
          <div><strong>{row.firsts}</strong><span>l&apos;avai{row.firsts > 1 ? "ent" : "t"} mis 1er</span></div>
        </div>
        <p className="crowd-verdict">
          Verdict Eurosport : <strong>{official ? `${place(official)} ${label(c)}` : `absent du top 10 ${label(c)}`}</strong>
        </p>
      </Pane>

      <section className="recap-card">
        <h2>Où les joueurs l&apos;avaient placé</h2>
        <ol className="recap-bars">
          {byPos.filter((r) => r.names.length).map((r) => (
            <li key={r.pos}>
              <span className={`medal ${r.pos <= 3 ? `m${r.pos}` : ""}`}>{r.pos}</span>
              <div className="rb-main">
                <div className="rb-bar"><span style={{ width: `${(r.names.length / maxCount) * 100}%` }} /></div>
                <div className="rb-names">{r.names.join(", ")}</div>
              </div>
              <span className="rb-pts">+{crowdPoints(r.pos) * r.names.length}</span>
            </li>
          ))}
        </ol>
        {missing.length > 0 && (
          <details className="recap-missing">
            <summary>Pas dans leur top 10 · {missing.length} joueur{missing.length > 1 ? "s" : ""}</summary>
            <p>{missing.join(", ")}</p>
          </details>
        )}
      </section>

      <nav className="recap-nav">
        {prev ? <Link href={`/top-joueurs/${c}/${prev}`} className="btn ghost">‹ {place(prev)} {label(c)}</Link> : <span />}
        {next ? <Link href={`/top-joueurs/${c}/${next}`} className="btn ghost">{place(next)} {label(c)} ›</Link> : <span />}
      </nav>
    </>
  );
}
