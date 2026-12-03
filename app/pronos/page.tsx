import { requireUser } from "@/lib/auth";
import { getCatalogLite, getLeague, getPredictions, getSuggestions, emptySlots } from "@/lib/data";
import { PRONO_SLOTS, currentSeason, isLocked, timeLeft } from "@/lib/season";
import { proposeAthlete, savePredictions } from "../actions";
import { Top10Form } from "../components/forms";
import { Onboarding } from "../components/onboarding";

export default async function Pronos({ searchParams }: { searchParams: Promise<{ bienvenue?: string }> }) {
  const user = await requireUser();
  const season = currentSeason();
  const locked = isLocked(season);
  const [preds, catalogue, suggestions] = await Promise.all([
    getPredictions([user.id], season),
    getCatalogLite(user),
    locked ? undefined : getSuggestions(season),
  ]);
  const mine = preds.get(user.id) ?? emptySlots(PRONO_SLOTS);
  const { bienvenue } = await searchParams;
  const welcomeAll = bienvenue === "tous";
  const welcome = typeof bienvenue === "string" && !welcomeAll ? await getLeague(bienvenue) : null;

  return (
    <>
      {welcomeAll && (
        <p className="alert ok" style={{ margin: "6px 0 14px" }}>
          🎉 Bienvenue ! Tu es dans le classement de tous les joueurs. Fais tes pronos avant le 21 décembre, tout
          s&apos;enregistre tout seul.
        </p>
      )}
      {welcome && (
        <p className="alert ok" style={{ margin: "6px 0 14px" }}>
          🎉 Bienvenue dans « {welcome.name} » ! Fais tes pronos, tout s&apos;enregistre tout seul.
        </p>
      )}
      <div className="section-title" style={{ marginTop: 6, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div>
          <h1>Mes pronos</h1>
        </div>
        {locked ? <span className="chip lock">🔒 Fermé</span> : <span className="chip wait">⏱ encore {timeLeft(season)}</span>}
      </div>
      <p className="muted" style={{ margin: "-4px 2px 18px" }}>
        {locked
          ? "Fermé. Voici tes pronos."
          : "Sélectionne tes pronos avant le 21 décembre."}
      </p>
      <Onboarding userId={user.id} compact />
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
      />
    </>
  );
}
