import Link from "next/link";
import { getOnboarding } from "@/lib/data";
import { currentSeason, isLocked } from "@/lib/season";

/** Checklist d'accueil : 3 actions qui se cochent toutes seules. Disparaît une fois tout fait. */
export async function Onboarding({ userId, compact = false }: { userId: number; compact?: boolean }) {
  const season = currentSeason();
  if (isLocked(season)) return null;
  const o = await getOnboarding(userId, season);
  const invite = o.ownedCode ? `/ligue/${o.ownedCode}` : "/ligues#creer";
  const steps: { done: boolean; label: string; href: string; note?: string }[] = [
    { done: o.picks > 0, label: "Fais ton premier prono", href: compact ? "#saisie" : "/pronos" },
    { done: !!o.ownedCode, label: "Crée ta ligue", href: "/ligues#creer" },
    { done: o.invited, label: "Invite tes potes", href: invite },
  ];
  const n = steps.filter((s) => s.done).length;
  if (n === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);
  // Sur la page Pronos : liste complète à l'arrivée, puis une seule ligne une fois le 1er prono fait.
  const list = (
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
  );
  if (compact && next > 0) {
    // Une seule ligne « Étape 2/3 · Crée ta ligue », qu'on déplie pour voir la checklist.
    return (
      <details className="onboarding compact">
        <summary>
          <span className="tick" aria-hidden>{next + 1}</span>
          <span className="grow">
            <span className="muted small">Étape {next + 1}/{steps.length} · </span>
            <span className="lbl">{steps[next].label}</span>
          </span>
          <span className="chev" aria-hidden>▾</span>
        </summary>
        <div className="onboarding-body">{list}</div>
      </details>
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
      {list}
    </section>
  );
}
