import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { getResults, revealState } from "@/lib/data";
import { currentSeason, isLocked, type Category } from "@/lib/season";
import { flag, shortName } from "@/lib/search";
import { Pane } from "../../../components/pane";

const place = (n: number) => (n === 1 ? "1re" : `${n}e`);
const label = (c: Category) => (c === "monde" ? "Monde" : "France");

/**
 * Récap d'une place dévoilée : l'athlète, où les joueurs l'avaient placé, et qui a mis quoi à cette place.
 * Seules les places déjà dévoilées sont accessibles (rien ne fuite sur les autres).
 */
export default async function PlaceRecap({
  params, searchParams,
}: { params: Promise<{ cat: string; pos: string }>; searchParams: Promise<{ saison?: string; ex?: string }> }) {
  await requireUser();
  await ensureSchema();
  const { cat, pos: rawPos } = await params;
  const { saison, ex } = await searchParams;
  const c = cat === "monde" || cat === "france" ? (cat as Category) : null;
  const pos = Number(rawPos);
  const season = saison ? Number(saison) : currentSeason();
  if (!c || !Number.isInteger(pos) || pos < 1 || pos > 10 || !isLocked(season)) notFound();

  const results = await getResults(season);
  const slot = results[c][pos - 1];
  if (!slot?.name) notFound(); // place pas encore dévoilée
  // ex-aequo : ?ex=2 affiche le 2e athlète de la place
  const off = ex === "2" && slot.also ? slot.also : slot;
  const other = slot.also ? (off === slot ? slot.also : slot) : null;
  const reveal = revealState(results);
  const isNew = !reveal.complete && reveal.latest.some((l) => l.category === c && l.position === pos);

  const athletes = new Map(
    (await sql<{ id: number; country: string; sport: string; display_name: string; last_name: string }[]>`
      SELECT id, country, sport, display_name, last_name FROM athletes`).map((a) => [a.id, a])
  );
  const info = off.id ? athletes.get(off.id) : undefined;
  const preds = await sql<{ user_id: number; position: number; athlete: string; athlete_id: number | null; name: string }[]>`
    SELECT p.user_id, p.position, p.athlete, p.athlete_id, u.display_name AS name
    FROM predictions p JOIN users u ON u.id = p.user_id
    WHERE p.season = ${season} AND p.category = ${c} AND p.position <= 10 AND p.athlete <> ''
    ORDER BY u.display_name`;
  const is = (a: { id: number | null; name: string }) => (p: (typeof preds)[number]) => (a.id && p.athlete_id ? p.athlete_id === a.id : p.athlete === a.name);
  const same = is(off);
  const anyOfficial = (p: (typeof preds)[number]) => same(p) || (!!other && is(other)(p));
  const players = [...new Map(preds.map((p) => [p.user_id, p.name])).entries()];
  const had = preds.filter(same);
  const hadIds = new Set(had.map((p) => p.user_id));
  const exact = had.filter((p) => p.position === pos);
  const missing = players.filter(([id]) => !hadIds.has(id)).map(([, n]) => n);
  const byPos = Array.from({ length: 10 }, (_, i) => had.filter((p) => p.position === i + 1).map((p) => p.name)).map((names, i) => ({ pos: i + 1, names }));
  const maxCount = Math.max(1, ...byPos.map((r) => r.names.length));

  // qui a mis quoi à cette place
  // tant que le top n'est pas entièrement dévoilé, on ne montre que les athlètes déjà dévoilés
  const catComplete = results[c].every((s) => s.name);
  const revealedAll = results[c].flatMap((s) => [s, s.also]).filter((x): x is NonNullable<typeof x> => !!x?.name);
  const isRevealed = (p: (typeof preds)[number]) => revealedAll.some((r) => is(r)(p));
  const groups = new Map<string, { label: string; cc: string; names: string[]; good: boolean; known: boolean }>();
  for (const p of preds.filter((p) => p.position === pos)) {
    const a = p.athlete_id ? athletes.get(p.athlete_id) : undefined;
    const k = p.athlete_id ? `#${p.athlete_id}` : p.athlete;
    const g = groups.get(k) ?? { label: a ? shortName(a.display_name, a.last_name, 26) : p.athlete, cc: a?.country.trim() ?? "", names: [], good: anyOfficial(p), known: isRevealed(p) };
    g.names.push(p.name);
    groups.set(k, g);
  }
  const allAtPlace = [...groups.values()].sort((a, b) => Number(b.good) - Number(a.good) || b.names.length - a.names.length);
  const atPlace = catComplete ? allAtPlace : allAtPlace.filter((g) => g.known);
  const secret = allAtPlace.filter((g) => !atPlace.includes(g)).reduce((t, g) => t + g.names.length, 0);
  const empty = players.length - allAtPlace.reduce((t, g) => t + g.names.length, 0);

  // places dévoilées voisines (navigation)
  const shown = results[c].map((s, i) => (s.name ? i + 1 : 0)).filter(Boolean);
  const prev = shown.filter((p) => p > pos).at(0); // place suivante dans l'ordre de révélation (10 → 1)
  const next = shown.filter((p) => p < pos).at(-1);
  const qs = season !== currentSeason() ? `?saison=${season}` : "";
  const tone = c === "monde" ? "arc" : "bleu";

  return (
    <>
      <Link href={`/palmares?${new URLSearchParams({ ...(qs ? { saison: String(season) } : {}), top: c })}`} className="back-link back-btn">
        <span aria-hidden>←</span> Résultats
      </Link>

      <Pane tone={tone} className="recap-hero">
        <div className="rh-top">
          <span className={`rh-place ${pos <= 3 ? `m${pos}` : ""}`}>{place(pos)}</span>
          <span className="rh-cat">{label(c)}{other && <span className="chip tie">ex-aequo</span>}{isNew && <span className="chip new">nouveau</span>}</span>
        </div>
        <div className="rh-who">
          <span className="rh-flag">{flag(info?.country.trim() || (c === "france" ? "FR" : "")) || "🏳️"}</span>
          <div style={{ minWidth: 0 }}>
            <h1>{info ? info.display_name : off.name}</h1>
            {info?.sport && <p>{info.sport}</p>}
          </div>
        </div>
        <div className="rh-stats">
          <div><strong>{had.length}</strong><span>l&apos;avai{had.length > 1 ? "ent" : "t"} dans leur top</span></div>
          <div><strong>{exact.length}</strong><span>pile à la {place(pos)}</span></div>
          <div><strong>{missing.length}</strong><span>ne l&apos;avai{missing.length > 1 ? "ent" : "t"} pas</span></div>
        </div>
        {other && (
          <Link className="rh-tie" href={`/palmares/${c}/${pos}?${new URLSearchParams({ ...(qs ? { saison: String(season) } : {}), ...(off === slot ? { ex: "2" } : {}) })}`}>
            Ex-aequo à la {place(pos)} avec <strong>{other.name}</strong> <span aria-hidden>›</span>
          </Link>
        )}
      </Pane>

      <section className="recap-card">
        <h2>Où les joueurs l&apos;avaient placé</h2>
        {had.length === 0 ? (
          <p className="muted">Personne ne l&apos;avait dans son top 10 {label(c)}.</p>
        ) : (
          <ol className="recap-bars">
            {byPos.filter((r) => r.names.length).map((r) => (
              <li key={r.pos} className={r.pos === pos ? "good" : ""}>
                <span className={`medal ${r.pos <= 3 ? `m${r.pos}` : ""}`}>{r.pos}</span>
                <div className="rb-main">
                  <div className="rb-bar"><span style={{ width: `${(r.names.length / maxCount) * 100}%` }} /></div>
                  <div className="rb-names">{r.names.join(", ")}</div>
                </div>
                <span className={`rb-pts ${r.pos === pos ? "exact" : ""}`}>{r.pos === pos ? "+3" : "+1"}</span>
              </li>
            ))}
          </ol>
        )}
        {missing.length > 0 && (
          <details className="recap-missing">
            <summary>Pas dans leur top 10 · {missing.length} joueur{missing.length > 1 ? "s" : ""}</summary>
            <p>{missing.join(", ")}</p>
          </details>
        )}
      </section>

      <section className="recap-card">
        <h2>Qui a mis quoi à la {place(pos)} place</h2>
        {atPlace.length === 0 ? (
          <p className="muted">{secret ? "Personne n'avait un athlète déjà dévoilé à cette place." : "Personne n'avait rempli cette place."}</p>
        ) : (
          <ul className="recap-groups">
            {atPlace.map((g) => (
              <li key={g.label} className={g.good ? "good" : ""}>
                <div className="rg-head">
                  <span className="rg-flag">{g.cc ? flag(g.cc) : "🏳️"}</span>
                  <span className="rg-name">{g.label}</span>
                  {g.good ? <span className="rg-ok">✓ +3</span> : <span className="rg-n">{g.names.length}</span>}
                </div>
                <div className="rg-players">{g.names.join(", ")}</div>
              </li>
            ))}
          </ul>
        )}
        {secret > 0 && (
          <p className="muted small" style={{ marginTop: 8 }}>
            🔒 {secret} joueur{secret > 1 ? "s ont" : " a"} mis un athlète pas encore dévoilé : on le saura plus tard.
          </p>
        )}
        {empty > 0 && <p className="muted small" style={{ marginTop: 8 }}>{empty} joueur{empty > 1 ? "s" : ""} sans prono à cette place.</p>}
      </section>

      {(prev || next) && (
        <nav className="recap-nav">
          {prev ? <Link href={`/palmares/${c}/${prev}${qs}`} className="btn ghost">‹ {place(prev)} {label(c)}</Link> : <span />}
          {next ? <Link href={`/palmares/${c}/${next}${qs}`} className="btn ghost">{place(next)} {label(c)} ›</Link> : <span />}
        </nav>
      )}
    </>
  );
}
