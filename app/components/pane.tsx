import type { ReactNode } from "react";

export type Tone = "jaune" | "arc" | "bleu";

/** Carte au style de « Mes pronos » : fond clair + bande (jaune / arc-en-ciel) ou carte bleue pour la France. */
export function Pane({ tone, className = "", children, ...rest }: { tone: Tone; className?: string; children: ReactNode; role?: string }) {
  return (
    <section className={`game pane ${tone === "bleu" ? "theme-blue" : "theme-rainbow"} ${className}`} {...rest}>
      {tone === "arc" && <div className="rainbow-band" />}
      {tone === "jaune" && <div className="yellow-band" />}
      <div className="art">{children}</div>
    </section>
  );
}
