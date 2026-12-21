export type Category = "monde" | "france";
/** Places qui comptent pour les points, et cases de réserve (tri perso, jamais comptées). */
export const TOP = 10;
export const RESERVE = 5;
export const PRONO_SLOTS = TOP + RESERVE;
export const CATEGORIES: Category[] = ["monde", "france"];
export const CATEGORY_LABEL: Record<Category, string> = {
  monde: "Top 10 Monde",
  france: "Top 10 France",
};

/** Horloge (TOP10_FAKE_NOW permet de simuler une date en test ; jamais défini en production). */
export function now(): Date {
  const fake = typeof process !== "undefined" ? process.env.TOP10_FAKE_NOW : undefined;
  return fake ? new Date(fake) : new Date();
}

/** Saison en cours = année civile (heure de Paris), janvier compris dans la saison précédente. */
export function currentSeason(now_ = now()): number {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "numeric" })
    .format(now_)
    .split("-")
    .map(Number);
  // En janvier on reste sur la saison précédente (verdict Eurosport de fin décembre)
  return m === 1 ? y - 1 : y;
}

/** Date limite : 21 décembre 23:59, heure de Paris (UTC+1 en hiver) — avant le début du compte à rebours Eurosport. */
/** Ex-aequo officiels : un 2e athlète qui partage une place (ex. 2026 : 10e France = Jeanmonnot et Wembanyama). */
export type Tie = { category: Category; position: number; id: number; name: string; at: string };
export const TIES: Record<number, Tie[]> = {
  2026: [{ category: "france", position: 10, id: 43, name: "Victor Wembanyama", at: "2026-12-21T15:55:00Z" }],
};

/** Places figées lors de la réouverture, même si le résultat n'est pas encore saisi dans l'admin. */
export function forcedFrozen(season: number): Record<Category, number[]> {
  if (season === 2026) return { monde: [], france: [10] };
  return { monde: [], france: [] };
}

export function deadline(season: number): Date {
  // 2026 : clôture définitive le 21 décembre à 17h02 (Paris), Eurosport ayant dévoilé un nouvel athlète.
  if (season === 2026) return new Date(Date.UTC(2026, 11, 21, 16, 2, 0));
  return new Date(Date.UTC(season, 11, 21, 23, 0, 0));
}

export function isLocked(season: number, at = now()): boolean {
  return at.getTime() >= deadline(season).getTime();
}

export function formatDeadline(season: number): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(deadline(season).getTime() - 60_000));
}

export function timeLeft(season: number, at = now()): string {
  const ms = deadline(season).getTime() - at.getTime();
  if (ms <= 0) return "Pronostics fermés";
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}
