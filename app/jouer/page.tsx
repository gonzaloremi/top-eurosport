import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

/**
 * Lien de campagne (« lien en commentaire ») : même parcours qu'une invitation de ligue.
 * Non connecté → création de compte → Mes pronos. Tout le monde est dans « Tous les joueurs ».
 * ?src=insta permet de mesurer la provenance.
 */
export default async function Jouer({ searchParams }: { searchParams: Promise<{ src?: string | string[] }> }) {
  const sp = await searchParams;
  const src = typeof sp.src === "string" ? sp.src.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 30) : "";
  if (await getUser()) redirect("/pronos");
  redirect(`/connexion?${new URLSearchParams({ mode: "inscription", next: "/pronos?bienvenue=tous", ...(src ? { src } : {}) })}`);
}
