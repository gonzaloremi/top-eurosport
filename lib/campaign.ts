/** Liens de campagne : cookies partagés entre la redirection /l/<slug> et l'inscription. */
export const SRC_COOKIE = "top10_src"; // dernier lien cliqué (30 jours) → attribué à l'inscription
export const VISITOR_COOKIE = "top10_vid"; // identifiant anonyme pour compter les personnes uniques

export const cleanSource = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);

export function slugify(name: string) {
  return (
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36)
      .replace(/-+$/g, "") || "lien"
  );
}

/** Robots d'aperçu (Facebook, WhatsApp…) et préchargements : ce ne sont pas des clics. */
export function isBotOrPrefetch(h: Headers) {
  const ua = h.get("user-agent") ?? "";
  if (!ua || /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|meta-external|whatsapp|telegram|discord|skype|linkedin|embedly|preview|curl|wget|python|headless/i.test(ua))
    return true;
  const purpose = `${h.get("purpose") ?? ""} ${h.get("sec-purpose") ?? ""} ${h.get("x-purpose") ?? ""} ${h.get("x-fb-purpose") ?? ""}`;
  return /prefetch|preview/i.test(purpose);
}
