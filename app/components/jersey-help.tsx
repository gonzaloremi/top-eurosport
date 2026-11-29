/** Textes d'explication des maillots (partagés entre les pages). */
export const JERSEY_HELP = {
  total: "Maillot jaune : total des points Monde + France (60 pts max). C'est le classement principal.",
  monde: "Maillot arc-en-ciel : points sur ton top 10 Monde uniquement (30 pts max).",
  france: "Maillot bleu : points sur ton top 10 France uniquement (30 pts max).",
};

export function JerseysHelp() {
  return (
    <>
      <strong>Les 3 maillots</strong>
      <span>🟨 <b>Jaune</b> : total Monde + France (60 pts max)</span>
      <span>🌈 <b>Arc-en-ciel</b> : top 10 Monde (30 pts max)</span>
      <span>🟦 <b>Bleu</b> : top 10 France (30 pts max)</span>
      <span className="muted-pop">Par athlète : 3 pts à la bonne place, 1 pt s&apos;il est dans le top 10 mais mal placé. Égalité : le plus de places exactes passe devant.</span>
    </>
  );
}
