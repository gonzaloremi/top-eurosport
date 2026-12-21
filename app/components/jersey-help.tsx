/** Contenus des fenêtres d'explication des maillots. */
export const JERSEY_HELP = {
  total: {
    title: "Maillot jaune",
    text: "Le classement principal : on additionne tes points du top 10 Monde et du top 10 France.",
    max: "60 pts",
    tone: "yellow",
  },
  monde: {
    title: "Maillot arc-en-ciel",
    text: "Seuls les points de ton top 10 Monde comptent.",
    max: "30 pts",
    tone: "rainbow",
  },
  france: {
    title: "Maillot bleu",
    text: "Seuls les points de ton top 10 France comptent.",
    max: "30 pts",
    tone: "blue",
  },
} as const;

export function Scoring() {
  return (
    <>
      <p className="help-points">
        <b>3 pts</b> si l&apos;athlète est à la bonne place, <b>1 pt</b> s&apos;il est dans le top 10 mais mal placé.
      </p>
      <p className="help-note">En cas d&apos;égalité de points, celui qui a trouvé le plus d&apos;athlètes de ce top 10 (bien ou mal placés) passe devant.</p>
    </>
  );
}

export function JerseyHelp({ k }: { k: keyof typeof JERSEY_HELP }) {
  const j = JERSEY_HELP[k];
  return (
    <>
      <p>{j.text}</p>
      <div className={`help-row ${j.tone}`}>
        <span>Maximum</span>
        <b>{j.max}</b>
      </div>
      <Scoring />
    </>
  );
}

export function JerseysHelp() {
  return (
    <>
      <p>3 maillots par ligue, avec le maximum de points possible :</p>
      <div className="help-row rainbow"><span>🌈 Arc-en-ciel · Monde</span><b>30 pts</b></div>
      <div className="help-row blue"><span>🟦 Bleu · France</span><b>30 pts</b></div>
      <div className="help-row yellow"><span>🟨 Jaune · Monde + France</span><b>60 pts</b></div>
      <Scoring />
    </>
  );
}
