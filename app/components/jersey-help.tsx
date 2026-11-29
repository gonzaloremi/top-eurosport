/** Contenus des fenêtres d'explication des maillots. */
export const JERSEY_HELP = {
  total: {
    title: "Maillot jaune",
    text: "Le classement principal : on additionne tes points du top 10 Monde et du top 10 France.",
    max: "60 pts max",
    tone: "yellow",
  },
  monde: {
    title: "Maillot arc-en-ciel",
    text: "Seuls les points de ton top 10 Monde comptent.",
    max: "30 pts max",
    tone: "rainbow",
  },
  france: {
    title: "Maillot bleu",
    text: "Seuls les points de ton top 10 France comptent.",
    max: "30 pts max",
    tone: "blue",
  },
} as const;

export function Scoring() {
  return (
    <>
      <div className="help-row green">✔ Bonne place : <b>3 pts</b></div>
      <div className="help-row orange">≈ Dans le top 10 mais mal placé : <b>1 pt</b></div>
      <p className="help-note">En cas d&apos;égalité, celui qui a le plus de places exactes passe devant.</p>
    </>
  );
}

export function JerseyHelp({ k }: { k: keyof typeof JERSEY_HELP }) {
  const j = JERSEY_HELP[k];
  return (
    <>
      <p>{j.text}</p>
      <div className={`help-row ${j.tone}`}>
        {j.title} · <b>{j.max}</b>
      </div>
      <Scoring />
    </>
  );
}

export function JerseysHelp() {
  return (
    <>
      <p>Chaque ligue (et le classement de tous les joueurs) distribue 3 maillots :</p>
      <div className="help-row yellow">🟨 Jaune : total Monde + France · <b>60 pts max</b></div>
      <div className="help-row rainbow">🌈 Arc-en-ciel : top 10 Monde · <b>30 pts max</b></div>
      <div className="help-row blue">🟦 Bleu : top 10 France · <b>30 pts max</b></div>
      <Scoring />
    </>
  );
}
