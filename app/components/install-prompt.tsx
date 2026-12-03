"use client";

import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Mode = "android" | "ios" | "inapp-ios" | "inapp-android";

const KEY = "top10-install-dismissed";

function dismissedRecently(days: number) {
  try {
    const t = Number(localStorage.getItem(KEY) || 0);
    return Date.now() - t < 1000 * 60 * 60 * 24 * days;
  } catch {
    return false;
  }
}

// Navigateurs intégrés (Facebook, Messenger, Instagram, TikTok, Snapchat, LinkedIn…) :
// pas d'« écran d'accueil » ni d'installation possible.
export function isInAppBrowser(ua: string) {
  return /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|musical_ly|TikTok|Snapchat|LinkedInApp|Line\//i.test(ua);
}

/** Lien qui rouvre la page de connexion (pseudo prérempli) dans le vrai navigateur. */
function targetUrl(pseudo?: string) {
  const u = new URL("/connexion", location.origin);
  u.searchParams.set("next", "/pronos");
  if (pseudo) u.searchParams.set("u", pseudo);
  return u;
}

export function InstallPrompt({ pseudo, onboarded = false }: { pseudo?: string; onboarded?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true;
    if (standalone) return;
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
    const isMobile = isIOS || /Android|Mobi/.test(ua);
    if (!isMobile) return;

    if (isInAppBrowser(ua)) {
      // On laisse d'abord jouer : la proposition n'arrive qu'une fois la checklist d'accueil terminée.
      if (!pseudo || !onboarded || dismissedRecently(3)) return;
      const t = setTimeout(() => setMode(isIOS ? "inapp-ios" : "inapp-android"), 1500);
      return () => clearTimeout(t);
    }

    if (dismissedRecently(14)) return;
    const onBIP = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
      setMode("android");
    };
    window.addEventListener("beforeinstallprompt", onBIP);
    let t: ReturnType<typeof setTimeout> | undefined;
    if (isIOS) t = setTimeout(() => setMode("ios"), 1200);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      if (t) clearTimeout(t);
    };
  }, [pseudo, onboarded]);

  function close() {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
    setMode(null);
  }

  function openExternal() {
    const u = targetUrl(pseudo);
    if (mode === "inapp-android") {
      const fallback = encodeURIComponent(u.href);
      location.href = `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
    } else {
      location.href = `x-safari-https://${u.host}${u.pathname}${u.search}`;
    }
  }

  async function copy() {
    const href = targetUrl(pseudo).href;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      window.prompt("Copie ce lien :", href);
    }
    setCopied(true);
  }

  if (!mode) return null;
  const inApp = mode === "inapp-ios" || mode === "inapp-android";
  const browser = mode === "inapp-android" ? "Chrome" : "Safari";
  return (
    <div className={`install-sheet${inApp ? " compact" : ""}`} role="dialog" aria-label="Installer l'application">
      {inApp && (
        <button className="install-close" onClick={close} aria-label="Fermer">
          ×
        </button>
      )}
      <img src="/icon-192.png" alt="" width={56} height={56} />
      <div className="grow">
        <strong>{inApp ? "Installe l'app" : "Installe Top10 sur ton téléphone"}</strong>
        {inApp ? (
          <p>
            Ouvre-la d&apos;abord dans {browser}. Sinon : <b>⋯</b> → <b>Ouvrir dans le navigateur</b>.
          </p>
        ) : mode === "android" ? (
          <p>Accès en un tap depuis l&apos;écran d&apos;accueil, comme une vraie app.</p>
        ) : (
          <p>
            Touche <span className="ios-share" aria-label="Partager">⬆︎</span> <b>Partager</b> en bas de Safari, puis{" "}
            <b>« Sur l&apos;écran d&apos;accueil »</b>.
          </p>
        )}
      </div>
      <div className="install-actions">
        {inApp && (
          <>
            <button className="btn" onClick={openExternal}>
              Ouvrir dans {browser}
            </button>
            <button className="btn ghost" onClick={copy}>
              {copied ? "Lien copié ✔" : "Copier le lien"}
            </button>
          </>
        )}
        {mode === "android" && (
          <button
            className="btn"
            onClick={async () => {
              if (!evt) return;
              await evt.prompt();
              await evt.userChoice.catch(() => null);
              close();
            }}
          >
            Installer
          </button>
        )}
        {!inApp && (
          <button className="btn ghost" onClick={close}>
            {mode === "ios" ? "OK" : "Plus tard"}
          </button>
        )}
      </div>
    </div>
  );
}
