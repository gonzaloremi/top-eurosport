import type { revealState } from "@/lib/data";
import Link from "next/link";

type Reveal = ReturnType<typeof revealState>;
const place = (n: number) => (n === 1 ? "1re" : `${n}e`);

/** Regroupe les places consécutives encore cachées en une seule ligne « 1 – 7 🔒 ». */
export function withHiddenRanges<T>(items: T[], hidden: (t: T) => boolean) {
  const out: ({ kind: "item"; item: T; index: number } | { kind: "range"; from: number; to: number })[] = [];
  items.forEach((item, i) => {
    const last = out.at(-1);
    if (!hidden(item)) out.push({ kind: "item", item, index: i });
    else if (last?.kind === "range" && last.to === i) last.to = i + 1;
    else out.push({ kind: "range", from: i + 1, to: i + 1 });
  });
  return out;
}

export function HiddenRange({ from, to, label }: { from: number; to: number; label: string }) {
  return (
    <li className="range secret" data-range={from === to ? `${from}` : `${from}–${to}`} style={{ counterIncrement: `p ${to - from + 1}` }}>
      <span className="grow">{label}</span>
    </li>
  );
}

/** Raccourci vers la page Top Eurosport, avec l'état de la révélation. */
export function RevealLink({ reveal, season }: { reveal: Reveal; season: number }) {
  const { monde, france } = reveal;
  const status = !reveal.started
    ? "Dévoilé place par place, de la 10e à la 1re"
    : reveal.complete
      ? "Les deux tops sont entièrement dévoilés"
      : `Dévoilé jusqu'à la ${place(Math.min(monde.deepest ?? 11, france.deepest ?? 11))} place`;
  return (
    <Link href={`/palmares?saison=${season}`} className="reveal-link">
      <span className="rl-icon" aria-hidden>{reveal.complete ? "🏆" : "🎬"}</span>
      <span className="grow">
        <strong>Top 10 Eurosport {season}</strong>
        <small>{status}</small>
      </span>
      <span className="chev" aria-hidden>›</span>
    </Link>
  );
}
