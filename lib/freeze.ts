/** Réouverture après une première révélation : places dévoilées et athlètes dévoilés figés (partagé client/serveur). */
import { normalize } from "./search";

type S = { id: number | null; name: string };

export function sameAthlete(a: S, b: S) {
  if (!a.name || !b.name) return false;
  if (a.id && b.id) return a.id === b.id;
  return normalize(a.name) === normalize(b.name);
}

/**
 * Cases figées d'une catégorie :
 * - la place déjà dévoilée par Eurosport (ex. la 10e) garde le choix du joueur ;
 * - une case qui contient déjà un athlète dévoilé reste telle quelle (pas de déplacement).
 */
export function frozenSlots(existing: S[], official: S[], top = 10, forced: number[] = []): boolean[] {
  const revealed = official.filter((o) => o.name);
  return existing.map((e, i) => (i < top && (!!official[i]?.name || forced.includes(i + 1))) || revealed.some((r) => sameAthlete(r, e)));
}

export function revealedIn(official: S[]) {
  return official.filter((o) => o.name);
}
