import { headers } from "next/headers";
import { getOnboarding } from "@/lib/data";
import { currentSeason, isLocked } from "@/lib/season";
import { OnboardingView } from "./onboarding-view";

/** Checklist d'accueil : 3 actions qui se cochent toutes seules, puis un message de fin. */
export async function Onboarding({ userId, compact = false }: { userId: number; compact?: boolean }) {
  const season = currentSeason();
  if (isLocked(season)) return null;
  const o = await getOnboarding(userId, season);
  if (o.closed) return null;
  const invite = o.ownedCode ? `/ligue/${o.ownedCode}` : "/ligues#creer";
  type Step = { done: boolean; label: string; href: string; down?: boolean; install?: boolean };
  const steps: Step[] = [
    compact
      ? { done: o.picks > 0, label: "Choisis ton n°1 juste en dessous", href: "#saisie", down: true }
      : { done: o.picks > 0, label: "Fais ton premier prono", href: "/pronos" },
    { done: !!o.ownedCode, label: "Crée ta propre ligue", href: "/ligues#creer" },
    { done: o.invited, label: "Invite tes potes", href: invite },
  ];
  // Étape 2 : l'app sur l'écran d'accueil (n'a de sens que sur téléphone).
  const ua = (await headers()).get("user-agent") ?? "";
  if (o.installed || /Android|iPhone|iPad|iPod|Mobi/i.test(ua))
    steps.splice(1, 0, { done: o.installed, label: "Installe l'app", href: "#installer", install: true });
  return <OnboardingView userId={userId} steps={steps} />;
}
