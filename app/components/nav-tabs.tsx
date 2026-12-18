"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavTabs() {
  const path = usePathname();
  const tabs = [
    { href: "/ligues", label: "Mes ligues", short: "Ligues", match: (p: string) => p.startsWith("/ligue") },
    { href: "/pronos", label: "Mes pronos", short: "Pronos", match: (p: string) => p.startsWith("/pronos") },
    { href: "/classement", label: "Classement", short: "Scores", match: (p: string) => p.startsWith("/classement") },
    { href: "/palmares", label: "Top Eurosport", short: "Top ES", match: (p: string) => p.startsWith("/palmares") },
  ];
  return (
    <nav className="tabs-nav" aria-label="Navigation">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className={t.match(path) ? "active" : ""}>
          <span className="l-full">{t.label}</span>
          <span className="l-short">{t.short}</span>
        </Link>
      ))}
    </nav>
  );
}
