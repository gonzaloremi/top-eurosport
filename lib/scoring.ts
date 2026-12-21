import type { Category } from "./season";

/** "Dembélé " / "dembele" / "Mc Intosh" / "McIntosh" -> même clé. */
export function normalize(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export type Top10 = string[]; // index 0 = 1er
export type PickScore = { position: number; athlete: string; points: 0 | 1 | 3 };

/**
 * Règle du jeu :
 *  - 3 pts : bon athlète à la bonne place
 *  - 1 pt  : athlète présent dans le top 10 officiel, mais mal placé
 *  - 0 pt  : athlète absent du top 10
 */
export function scoreCategory(
  picks: Top10,
  official: Top10,
  aliases: Map<string, string> = new Map(),
  keyOf: (n: string) => string = normalize
): { total: number; exact: number; found: number; details: PickScore[] } {
  const key = (n: string) => {
    const k = keyOf(n);
    return aliases.get(k) ?? k;
  };
  const officialKeys = official.map((a) => (a ? key(a) : ""));
  const officialSet = new Set(officialKeys.filter(Boolean));
  const seen = new Set<string>();
  let total = 0;
  let exact = 0;
  let found = 0;
  const details: PickScore[] = picks.map((athlete, i) => {
    if (!athlete || officialSet.size === 0) return { position: i + 1, athlete, points: 0 };
    const k = key(athlete);
    if (seen.has(k)) return { position: i + 1, athlete, points: 0 }; // doublon (après fusion)
    seen.add(k);
    let points: 0 | 1 | 3 = 0;
    if (officialKeys[i] && officialKeys[i] === k) {
      points = 3;
      exact++;
    } else if (officialSet.has(k)) points = 1;
    total += points;
    if (points > 0) found++;
    return { position: i + 1, athlete, points };
  });
  return { total, exact, found, details };
}

export type Standing = {
  userId: number;
  name: string;
  submitted: boolean;
  monde: number;
  france: number;
  total: number;
  exact: number;
  /** départage : nombre d'athlètes trouvés dans le top 10 (bien ou mal placés), par maillot */
  found: { monde: number; france: number; total: number };
  /** scores avant la dernière révélation (pour les flèches ▲▼), absent s'il n'y en a pas */
  prev?: { monde: number; france: number; total: number; exact: number; found: { monde: number; france: number; total: number } };
};

export function rankBy<T>(rows: T[], score: (r: T) => number, tiebreak: (r: T) => number) {
  const sorted = [...rows].sort((a, b) => score(b) - score(a) || tiebreak(b) - tiebreak(a));
  let lastRank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    const rank =
      i > 0 && score(prev) === score(r) && tiebreak(prev) === tiebreak(r) ? lastRank : i + 1;
    lastRank = rank;
    return { rank, row: r };
  });
}

export type { Category };

export type RevealPick = PickScore & { hidden: boolean; pending: boolean; early: boolean };

/**
 * Révélation progressive (Eurosport dévoile une place par jour, de la 10e à la 1re).
 *  - 3 pts / 1 pt comme d'habitude, calculés sur les athlètes déjà dévoilés ;
 *  - un athlète déjà dévoilé ailleurs que là où on l'a placé rapporte son point tout de suite,
 *    même si notre place n'est pas encore dévoilée (« early ») : ce sera forcément 1 pt ;
 *  - 0 « en attente » tant que l'athlète choisi à une place dévoilée peut encore apparaître plus haut ;
 *  - les autres places non dévoilées restent cachées (hidden).
 * Le score ne baisse jamais et, une fois les 10 places dévoilées, il vaut exactement scoreCategory.
 */
export function scoreProgressive(picks: string[], official: string[]) {
  const complete = official.length > 0 && official.every(Boolean);
  const res = scoreCategory(picks, official, new Map(), (k) => k);
  const details: RevealPick[] = res.details.map((d, i) => {
    const early = !official[i] && d.points > 0;
    return {
      ...d,
      early,
      hidden: !official[i] && !early,
      pending: !!official[i] && !!picks[i] && d.points === 0 && !complete,
    };
  });
  return { total: res.total, exact: res.exact, found: res.found, details, revealed: official.filter(Boolean).length };
}
