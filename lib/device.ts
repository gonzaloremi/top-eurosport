import { headers } from "next/headers";

/** La requête vient d'un téléphone/tablette (l'étape « Installe l'app » n'existe que là). */
export async function isMobileRequest() {
  const ua = (await headers()).get("user-agent") ?? "";
  return /Android|iPhone|iPad|iPod|Mobi/i.test(ua);
}
