import Link from "next/link";
import { getOnboarding } from "@/lib/data";
import { currentSeason, isLocked } from "@/lib/season";

/** Checklist d'accueil : 4 actions qui se cochent toutes seules. Disparaît une fois tout fait. */
export async function Onboarding({ userId, compact = false }: { userId: number; compact?: boolean }) {
  const season = currentSeason();
  if (isLocked(season)) return null;
  const o = await getOnboarding(userId, season);
  const invite = o.ownedCode ? `/ligue/${o.ownedCode}` : "/ligues#creer";
  const steps = [
    { done: o.picks > 0, label: "Fais ton premier prono", href: "/pronos" },
    { done: !!o.ownedCode, label: "Crée ta ligue", href: "/ligues#creer" },
    { done: o.invited, label: "Invite tes potes", href: invite },
    { done: o.picks >= 20, label: "Complète tes 20 pronos", href: "/pronos", note: o.picks > 0 && o.picks < 20 ? `${o.picks}/20` : undefined },
  ];
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);
  if (compact) {
    // Sur la page Pronos : rien tant que le 1er prono n'est pas fait (on y est déjà).
    if (next === 0) return null;
    const s = steps[next];
    return (
      <section className="onboarding compact" aria-label="Bien démarrer">
        <Link href={s.href}>
          <span className="tick" aria-hidden>{next + 1}</span>
          <span className="grow">
            <span className="muted small">Bien démarrer {n}/{steps.length} · </span>
            <span className="lbl">{s.label}</span>
          </span>
          <span className="go" aria-hidden>→</span>
        </Link>
      </section>
    );
  }
  return (
    <section className="onboarding" aria-label="Bien démarrer">
      <div className="onboarding-head">
        <strong>Bien démarrer</strong>
        <span className="muted small">{n}/{steps.length}</span>
        <span className="progress grow" aria-hidden>
          <span style={{ width: `${(n / steps.length) * 100}%` }} />
        </span>
      </div>
      <ol>
        {steps.map((s, i) => (
          <li key={s.label} className={s.done ? "done" : i === next ? "next" : ""}>
            <Link href={s.href}>
              <span className="tick" aria-hidden>{s.done ? "✓" : i + 1}</span>
              <span className="grow">{s.label}</span>
              {s.note && <span className="muted small">{s.note}</span>}
              {!s.done && <span className="go" aria-hidden>→</span>}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
