"use client";

import { useEffect } from "react";
import { ping } from "../actions";
import { isInAppBrowser, isStandalone } from "./install-prompt";

const GAP = 30 * 60 * 1000; // nouvelle visite après 30 min sans ouvrir l'app

/** Compte les visites (DAU/WAU) : au chargement et à chaque retour sur l'app, au plus une fois par visite. */
export function ActivityPing({ userId }: { userId: number }) {
  useEffect(() => {
    const key = `top10-ping-${userId}`;
    // Appareil connu (joueurs connectés avant ce cookie) : la page de connexion s'ouvrira sur « Connexion »
    if (!document.cookie.includes("top10_known=")) document.cookie = "top10_known=1; path=/; max-age=34560000; samesite=lax";
    const via = () => {
      const ua = navigator.userAgent;
      if (isStandalone()) return "app";
      if (isInAppBrowser(ua)) return "integre";
      return /Android|iPhone|iPad|iPod|Mobi/i.test(ua) ? "mobile" : "ordi";
    };
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      let last = 0;
      try {
        last = Number(localStorage.getItem(key) || 0);
      } catch {}
      const newDay = new Date(last).toDateString() !== new Date(now).toDateString();
      if (now - last < GAP && !newDay) {
        try {
          localStorage.setItem(key, String(now)); // toujours actif : la visite continue
        } catch {}
        return;
      }
      try {
        localStorage.setItem(key, String(now));
      } catch {}
      ping(via()).catch(() => {});
    };
    beat();
    document.addEventListener("visibilitychange", beat);
    return () => document.removeEventListener("visibilitychange", beat);
  }, [userId]);
  return null;
}
