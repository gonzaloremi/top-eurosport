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

/** Raccourci vers la page Résultats : la dernière place dévoilée, ou l'état de la révélation. */
export function RevealLink({ reveal, season }: { reveal: Reveal; season: number }) {
  const last = !reveal.complete ? reveal.last : null;
  const status = !reveal.started
    ? "Dévoilé place par place, de la 10e à la 1re"
    : reveal.complete
      ? "Les deux tops sont entièrement dévoilés"
      : last
        ? `Dernière révélation · ${place(last.position)} ${last.category === "monde" ? "Monde" : "France"}`
        : "";
  const href = `/palmares?${new URLSearchParams({ saison: String(season), ...(last ? { top: last.category } : {}) })}`;
  return (
    <Link href={href} className="reveal-link">
      <span className="rl-icon" aria-hidden>{reveal.complete ? "🏆" : "🎬"}</span>
      <span className="grow">
        <strong>{last ? last.name : `Résultats ${season}`}</strong>
        <small>{status}</small>
      </span>
      <span className="chev" aria-hidden>›</span>
    </Link>
  );
}

/** Bandeau « Dernière révélation » : la dernière personne dévoilée, cliquable vers son classement. */
export function LastReveal({ reveal, href }: { reveal: Reveal; href: string }) {
  const last = reveal.last;
  if (!last || reveal.complete) return null;
  return (
    <Link href={href} className="reveal-status" scroll={false}>
      <span className="rs-dot" aria-hidden />
      <span className="grow">
        <small>Dernière révélation · {place(last.position)} {last.category === "monde" ? "Monde" : "France"}</small>
        <strong>{last.name}</strong>
      </span>
      <span className="chev" aria-hidden>›</span>
    </Link>
  );
}

/** Annonce du top 10 des joueurs (pronos additionnés), au format « Dernière révélation ». */
export function CrowdBanner({ monde, france }: { monde?: string; france?: string }) {
  if (!monde && !france) return null;
  return (
    <Link href="/top-joueurs" className="reveal-status crowd-banner">
      <span className="rs-dot" aria-hidden />
      <span className="grow">
        <small>Nouveau · Le top 10 des joueurs est dévoilé</small>
        <strong>🏆 {[monde, france].filter(Boolean).join(" · ")}</strong>
      </span>
      <span className="chev" aria-hidden>›</span>
    </Link>
  );
}
