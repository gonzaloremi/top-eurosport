import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { sql, ensureSchema } from "@/lib/db";
import { allAthletes } from "@/lib/athletes";
import { computeStandings, getMembers, getMyLeagues } from "@/lib/data";
import { currentSeason, isLocked, type Category } from "@/lib/season";
import { flag, shortName } from "@/lib/search";
import { standingRows } from "../../components/standings";
import { Jersey } from "../../components/jersey";
import { FichePicks } from "../../components/fiche-picks";

const place = (n: number) => (n === 1 ? "1er" : `${n}e`);

/** Fiche joueur : synthèse de ses 3 classements puis ses pronos Monde / France, points par athlète. */
export default async function Fiche({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ ligue?: string; saison?: string; maillot?: string }> }) {
  const viewer = await requireUser();
  await ensureSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [player] = await sql<{ id: number; display_name: string }[]>`SELECT id, display_name FROM users WHERE id = ${id}`;
  if (!player) notFound();
  const { ligue, saison, maillot } = await searchParams;
  const now = currentSeason();
  const season = Number(saison) && Number(saison) <= now ? Number(saison) : now;
  const locked = isLocked(season);
  const mine = player.id === viewer.id;

  // Périmètre : la ligue d'où l'on vient (si j'en fais partie et le joueur aussi), sinon le général
  const myLeagues = await getMyLeagues(viewer.id);
  const lg = typeof ligue === "string" ? myLeagues.find((l) => l.code === ligue.toUpperCase()) : undefined;
  const leagueMembers = lg ? await getMembers(lg.id) : null;
  const league = lg && leagueMembers?.some((m) => m.id === player.id) ? lg : undefined;
  const scope = league ? leagueMembers! : await sql<{ id: number; display_name: string }[]>`SELECT id, display_name FROM users ORDER BY created_at`;

  const { standings, details, preds, reveal } = await computeStandings(scope, season, viewer.id);
  const published = reveal.started;
  const athletes = new Map((await allAthletes()).map((a) => [a.id, a]));
  const back = `/classement?${new URLSearchParams({ ...(league ? { ligue: league.code } : {}), ...(season !== now ? { saison: String(season) } : {}), ...(maillot === "arc" || maillot === "bleu" ? { maillot } : {}) })}`;
  const d = details.get(player.id);
  const raw = preds.get(player.id);
  const showPicks = mine || locked;

  const synth = ([["total", "Jaune", "yellow", "jaune"], ["monde", "Arc-en-ciel", "rainbow", "arc"], ["france", "Bleu", "blue", "bleu"]] as const).map(
    ([k, label, variant, tone]) => {
      const rows = standingRows(standings, k);
      return { k, label, variant, tone, row: rows.find((r) => r.id === player.id), of: rows.length };
    }
  );

  const list = (c: Category) => {
    if (!d || !raw) return <p className="muted fiche-empty">Pas de prono pour ce top.</p>;
    const lines = d[c].details;
    if (!mine && d[c].revealed === 0)
      return <p className="muted fiche-empty">🔒 Ses pronos se dévoilent place par place, avec le top 10 Eurosport.</p>;
    const out: ({ from: number; to: number } | (typeof lines)[number])[] = [];
    for (const l of lines) {
      const last = out.at(-1);
      if (!(l.hidden && !mine)) out.push(l);
      else if (last && "from" in last && last.to === l.position - 1) last.to = l.position;
      else out.push({ from: l.position, to: l.position });
    }
    const exact = lines.filter((l) => l.points === 3).length;
    const inTop = lines.filter((l) => l.points === 1).length;
    return (
      <section className={`soft-card tone-${c === "monde" ? "arc" : "bleu"} fiche-list`}>
        <div className="fl-head">
          <h2>Top 10 {c === "monde" ? "Monde" : "France"}</h2>
          {published && <span className="fl-pts">{d[c].total}<small> pt{d[c].total > 1 ? "s" : ""}</small></span>}
        </div>
        {published && (
          <p className="muted small" style={{ margin: "2px 0 10px" }}>
            {exact} à la bonne place · {inTop} dans le top mais mal placé{inTop > 1 ? "s" : ""}
            {!reveal[c].complete && <> · {reveal[c].count}/10 places dévoilées</>}
          </p>
        )}
        <ol className="fiche-picks">
          {out.map((g) =>
            "from" in g ? (
              <li key={`r${g.from}`} className="fp hidden-range">
                <span className="medal">{g.from === g.to ? g.from : `${g.from}–${g.to}`}</span>
                <div className="fp-tile">🔒 Pas encore dévoilé</div>
              </li>
            ) : (
              (() => {
                const slot = raw[c][g.position - 1];
                const a = slot?.id ? athletes.get(slot.id) : undefined;
                return (
                  <li key={g.position} className={`fp ${g.hidden ? "waiting" : ""}`}>
                    <span className={`medal ${g.position <= 3 ? `m${g.position}` : ""}`}>{g.position}</span>
                    <div className="fp-tile">
                      <span className="flag">{a ? flag(a.country.trim()) : g.athlete ? "🏳️" : ""}</span>
                      <span className="fp-name">
                        <span className="nm">{g.athlete ? (a ? shortName(a.display_name, a.last_name) : g.athlete) : <span className="muted">—</span>}</span>
                        {g.athlete && <small>{g.hidden ? "place pas encore dévoilée" : a?.sport ?? ""}</small>}
                      </span>
                      {!g.hidden && g.athlete && published &&
                        (g.pending ? <span className="pts pts-wait" title="Peut encore apparaître plus haut">?</span>
                          : <span className={`pts pts-${g.points}`}>{g.points}</span>)}
                    </div>
                  </li>
                );
              })()
            )
          )}
        </ol>
      </section>
    );
  };

  return (
    <>
      <Link href={back} className="back-link">‹ Classement {league ? league.name : "Général"}</Link>

      <div className="fiche-head">
        <div className="fh-avatar" aria-hidden>{player.display_name.slice(0, 1).toUpperCase()}</div>
        <div style={{ minWidth: 0 }}>
          <div className="kicker">Fiche joueur · saison {season}</div>
          <h1>{player.display_name}{mine && <span className="fh-me">moi</span>}</h1>
          <p className="muted small">{league ? `Ligue ${league.name}` : "Classement général"} · {scope.length} joueurs</p>
        </div>
      </div>

      {locked && (
        <div className="fiche-synth">
          {synth.map((s) => (
            <div key={s.k} className={`fs-tile tone-${s.tone}`}>
              <Jersey variant={s.variant} size={30} />
              <span className="fs-label">{s.label}</span>
              {published && s.row ? (
                <>
                  <strong>{place(s.row.rank)}<small>/{s.of}</small></strong>
                  <span className="fs-pts">{s.row.pts} pt{s.row.pts > 1 ? "s" : ""}</span>
                  {s.row.move !== undefined && s.row.move !== 0 && (
                    <span className={`move ${s.row.move > 0 ? "up" : "down"}`}>{s.row.move > 0 ? `▲${s.row.move}` : `▼${-s.row.move}`}</span>
                  )}
                </>
              ) : (
                <strong className="fs-wait">–</strong>
              )}
            </div>
          ))}
        </div>
      )}

      {showPicks ? (
        <FichePicks initial={maillot === "bleu" ? "france" : "monde"} monde={list("monde")} france={list("france")} />
      ) : (
        <section className="card">
          <p>🔒 Les pronos de {player.display_name} restent secrets jusqu&apos;à la clôture.</p>
        </section>
      )}
    </>
  );
}
