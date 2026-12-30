import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { crowdTop } from "@/lib/crowd";
import { currentSeason, isLocked, type Category } from "@/lib/season";
import { flag, shortName } from "@/lib/search";
import { Pane } from "../components/pane";
import { FichePicks } from "../components/fiche-picks";

export const dynamic = "force-dynamic";

/** Le top 10 des joueurs : tous les pronos additionnés (1er = 10 pts … 10e = 1 pt). */
export default async function TopJoueurs({ searchParams }: { searchParams: Promise<{ top?: string }> }) {
  await requireUser();
  const season = currentSeason();
  if (!isLocked(season)) notFound(); // les pronos doivent être clos
  const { top } = await searchParams;
  const { players, top: rows } = await crowdTop(season);

  const list = (c: Category) => (
    <Pane tone={c === "monde" ? "arc" : "bleu"} className="fiche-list">
      <div className="fl-head">
        <h2>{c === "monde" ? "Monde" : "France"}</h2>
        <span className="muted small">{players[c]} joueurs</span>
      </div>
      <ol className="fiche-picks" style={{ marginTop: 10 }}>
        {rows[c].map((r, i) => (
          <li key={r.key} className="fp has-who">
            <span className={`medal ${i < 3 ? `m${i + 1}` : ""}`}>{i + 1}</span>
            <Link href={`/top-joueurs/${c}/${i + 1}`} className="fp-link">
              <div className="fp-tile">
                <span className="flag">{flag(r.country || (c === "france" ? "FR" : ""))}</span>
                <span className="fp-name">
                  <span className="nm">{shortName(r.name)}</span>
                  <small>{r.sport && `${r.sport} · `}{r.voters} joueur{r.voters > 1 ? "s" : ""}</small>
                </span>
                <span className="crowd-pts">{r.pts}<small>pts</small></span>
                <span className="chev" aria-hidden>›</span>
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </Pane>
  );

  return (
    <>
      <Link href="/palmares" className="back-link back-btn"><span aria-hidden>←</span> Résultats</Link>
      <div className="section-title" style={{ marginTop: 6 }}>
        <div>
          <div className="kicker">Saison {season}</div>
          <h1>Le top 10 des joueurs</h1>
        </div>
      </div>
      <p className="muted" style={{ margin: "-4px 2px 16px" }}>
        Tous vos pronos additionnés : un athlète mis 1er rapporte 10 points, 2e 9 points… 10e 1 point.
      </p>
      <FichePicks key={top ?? ""} initial={top === "france" ? "france" : "monde"} monde={list("monde")} france={list("france")} />
    </>
  );
}
