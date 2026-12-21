import { requireUser } from "@/lib/auth";
import { frozenSlots, revealedIn } from "@/lib/freeze";
import { getResults, getCatalogLite, getLeague, getOnboarding, getPredictions, getSuggestions, emptySlots } from "@/lib/data";
import { PRONO_SLOTS, currentSeason, forcedFrozen, isLocked, timeLeft } from "@/lib/season";
import { proposeAthlete, savePredictions } from "../actions";
import { Top10Form } from "../components/forms";
import { Onboarding } from "../components/onboarding";

export default async function Pronos({ searchParams }: { searchParams: Promise<{ bienvenue?: string }> }) {
  const user = await requireUser();
  const season = currentSeason();
  const locked = isLocked(season);
  const [preds, catalogue, suggestions, official] = await Promise.all([
    getPredictions([user.id], season),
    getCatalogLite(user),
    locked ? undefined : getSuggestions(season),
    getResults(season),
  ]);
  const mine = preds.get(user.id) ?? emptySlots(PRONO_SLOTS);
  // Réouverture : places déjà dévoilées par Eurosport figées, athlètes dévoilés exclus de la recherche.
  const forced = forcedFrozen(season);
  const frozen = {
    monde: frozenSlots(mine.monde, official.monde, 10, forced.monde),
    france: frozenSlots(mine.france, official.france, 10, forced.france),
  };
  const banned = {
    monde: revealedIn(official.monde).map((o) => o.id).filter((x): x is number => !!x),
    france: revealedIn(official.france).map((o) => o.id).filter((x): x is number => !!x),
  };
  const anyFrozen = !locked && (banned.monde.length > 0 || banned.france.length > 0 || frozen.monde.some(Boolean) || frozen.france.some(Boolean));
  const revealedPlaces = (["monde", "france"] as const).flatMap((c) =>
    official[c].map((o, i) => (o.name || forced[c].includes(i + 1) ? `${i + 1}e ${c === "monde" ? "Monde" : "France"}` : "")).filter(Boolean)
  );
  const { bienvenue } = await searchParams;
  const welcomeAll = bienvenue === "tous";
  const welcome = typeof bienvenue === "string" && !welcomeAll ? await getLeague(bienvenue) : null;

  // Arrivée d'un nouveau joueur : juste la bienvenue et le top 10 (la checklist viendra ensuite).
  const arriving = !locked && (welcomeAll || !!welcome);

  return (
    <>
      {arriving ? (
        <section className="game theme-night dots welcome-card">
          <div className="rainbow-band" />
          <div className="art" style={{ minHeight: 0 }}>
            <h2 className="welcome-title">
              {welcome ? `Bienvenue dans la ligue ${welcome.name}` : "Bienvenue dans la course"} 🎉
            </h2>
            <p className="welcome-sub">Fais tes pronos du top 10 Monde et France</p>
            <p className="muted small">⏱ encore {timeLeft(season)} avant la clôture</p>
          </div>
        </section>
      ) : (
        <>
          <div className="section-title" style={{ marginTop: 6, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div>
              <h1>Mes pronos</h1>
            </div>
            {locked ? <span className="chip lock">🔒 Fermé</span> : <span className="chip wait">⏱ encore {timeLeft(season)}</span>}
          </div>
          <p className="muted" style={{ margin: "-4px 2px 18px" }}>
            {locked ? "Fermé. Voici tes pronos." : anyFrozen ? "Derniers changements jusqu'à ce soir 23h59." : "Sélectionne tes pronos avant le 21 décembre."}
          </p>
          {anyFrozen && (
            <div className="freeze-note">
              <span aria-hidden>🔒</span>
              <span>
                <strong>{revealedPlaces.join(" et ")} figée{revealedPlaces.length > 1 ? "s" : ""}</strong>
                <span className="muted small"> · déjà dévoilée{revealedPlaces.length > 1 ? "s" : ""} par Eurosport. Tout le reste est modifiable jusqu&apos;à 23h59.</span>
              </span>
            </div>
          )}
          <Onboarding userId={user.id} compact />
        </>
      )}
      <div id="saisie" style={{ scrollMarginTop: 12 }} />
      <Top10Form
        action={savePredictions}
        propose={proposeAthlete}
        initial={mine}
        catalogue={catalogue}
        disabled={locked}
        submitLabel="Enregistrer mes pronos"
        autoSave
        suggestions={suggestions}
        frozen={anyFrozen ? frozen : undefined}
        banned={anyFrozen ? banned : undefined}
        hint={!(await getOnboarding(user.id, season)).closed}
      />
    </>
  );
}
