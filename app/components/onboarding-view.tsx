"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Step = { done: boolean; label: string; href: string; down?: boolean };

/** Descend jusqu'à la 1re case et y met le curseur (ce qui ouvre les suggestions). */
function focusFirst(e: React.MouseEvent) {
  const input = document.querySelector<HTMLInputElement>("#saisie ~ form .picker input:not([type=hidden])");
  if (!input) return;
  e.preventDefault();
  input.scrollIntoView({ behavior: "smooth", block: "center" });
  setTimeout(() => input.focus(), 350);
}

/**
 * Affichage de la checklist. On garde en mémoire (localStorage) les étapes déjà vues cochées pour
 * animer celles qui viennent de passer, et afficher le message de fin une seule fois.
 */
export function OnboardingView({ userId, steps, compact }: { userId: number; steps: Step[]; compact: boolean }) {
  const key = `top10-onb-${userId}`;
  const mask = steps.map((s) => (s.done ? "1" : "0")).join("");
  const allDone = !mask.includes("0");
  const [just, setJust] = useState<number[]>([]); // étapes qui viennent d'être cochées
  const [open, setOpen] = useState(false); // version compacte dépliée
  const [celebrate, setCelebrate] = useState(false);

  useEffect(() => {
    let prev: string | null = null;
    try {
      prev = localStorage.getItem(key);
      localStorage.setItem(key, mask);
    } catch {}
    if (!prev || prev === mask) return;
    const fresh = [...mask].flatMap((c, i) => (c === "1" && prev![i] !== "1" ? [i] : []));
    if (!fresh.length) return;
    setJust(fresh);
    if (allDone) {
      setCelebrate(true);
      return;
    }
    // On montre la coche dans la liste complète, puis on replie en douceur.
    setOpen(true);
    const t = setTimeout(() => {
      setJust([]);
      setOpen(false);
    }, 2800);
    return () => clearTimeout(t);
  }, [key, mask, allDone]);

  const next = steps.findIndex((s) => !s.done);
  const n = steps.filter((s) => s.done).length;

  const list = (
    <ol>
      {steps.map((s, i) => (
        <li key={s.label} className={`${s.done ? "done" : i === next ? "next" : ""} ${just.includes(i) ? "just" : ""}`}>
          <Link href={s.href} onClick={s.down && !s.done ? focusFirst : undefined}>
            <span className="tick" aria-hidden>{s.done ? "✓" : i + 1}</span>
            <span className="grow"><span className="txt">{s.label}</span></span>
            {!s.done && <span className={`go ${s.down ? "down" : ""}`} aria-hidden>{s.down ? "↓" : "→"}</span>}
          </Link>
        </li>
      ))}
    </ol>
  );

  if (allDone) {
    if (!celebrate) return null;
    return (
      <section className="onboarding finished" aria-live="polite">
        <button className="onb-close" aria-label="Fermer" onClick={() => setCelebrate(false)}>
          ×
        </button>
        <div className="onb-trophy" aria-hidden>🏆</div>
        <strong>Bravo !</strong>
        <p>Tu as toutes les clés en main pour être le meilleur pronostiqueur.</p>
        {list}
      </section>
    );
  }

  if (compact && next > 0) {
    return (
      <details className="onboarding compact" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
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
    <section className="onboarding glow" aria-label="Bien démarrer">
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
