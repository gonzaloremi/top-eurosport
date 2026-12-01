/** Pseudos : minuscules, sans accents, lettres/chiffres/_/-/., 2 à 20 caractères. */
export const PSEUDO_MIN = 2;
export const PSEUDO_MAX = 20;

export function cleanPseudo(raw: string, typing = false): string {
  let s = raw.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (s.includes("@")) s = s.split("@")[0]; // pas d'adresse email en pseudo
  return s
    .replace(typing ? /^\s+/ : /^\s+|\s+$/g, "")
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9_.-]/g, "")
    .replace(/[_.-]{2,}/g, (m) => m[0])
    .replace(/^[_.-]+/, "")
    .slice(0, PSEUDO_MAX)
    .replace(typing ? /$^/ : /[_.-]+$/, "");
}

export function isValidPseudo(p: string): boolean {
  return p.length >= PSEUDO_MIN && p.length <= PSEUDO_MAX && /^[a-z0-9][a-z0-9_.-]*$/.test(p);
}
