"use client";

import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

function parts(ms: number) {
  ms = Math.max(0, ms);
  return {
    j: Math.floor(ms / 86_400_000),
    h: Math.floor((ms % 86_400_000) / 3_600_000),
    m: Math.floor((ms % 3_600_000) / 60_000),
    s: Math.floor((ms % 60_000) / 1000),
  };
}

/** Compte à rebours qui défile à la seconde. `serverNow` recale l'horloge du téléphone sur celle du serveur. */
export function Countdown({ deadline, serverNow }: { deadline: number; serverNow: number }) {
  const [left, setLeft] = useState(deadline - serverNow);
  useEffect(() => {
    const offset = serverNow - Date.now();
    const tick = () => setLeft(deadline - (Date.now() + offset));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline, serverNow]);
  const t = parts(left);
  return (
    <div className="timer" role="timer" aria-label="Temps restant avant la clôture">
      <div className="unit"><div className="num">{pad(t.j)}</div><div className="lbl">jours</div></div>
      <div className="unit"><div className="num">{pad(t.h)}</div><div className="lbl">heures</div></div>
      <div className="unit"><div className="num">{pad(t.m)}</div><div className="lbl">min</div></div>
      <div className="unit"><div className="num">{pad(t.s)}</div><div className="lbl">sec</div></div>
    </div>
  );
}
