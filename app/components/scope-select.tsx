"use client";

import { useRouter } from "next/navigation";

/** Choix du périmètre du classement : tous les joueurs ou une de mes ligues. */
export function ScopeSelect({ options, value }: { options: { href: string; label: string; value: string }[]; value: string }) {
  const router = useRouter();
  return (
    <label className="scope-select">
      <select
        value={value}
        onChange={(e) => {
          // garde le maillot affiché en changeant de ligue
          const u = new URL(options.find((o) => o.value === e.target.value)!.href, location.href);
          const m = new URL(location.href).searchParams.get("maillot");
          if (m) u.searchParams.set("maillot", m);
          router.push(u.pathname + u.search, { scroll: false });
        }}
        aria-label="Classement : général ou ligue">
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}
