"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Mode = "android" | "android-manual" | "ios" | "inapp-ios" | "inapp-android";
type W = Window & { __bip?: BIPEvent | null };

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

/** Ouvre la proposition d'installation (bouton « Installer l'app » des paramètres). */
export function openInstall() {
  dispatchEvent(new Event("top10-install"));
}

export function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function InstallPrompt({ pseudo, onboarded = false }: { pseudo?: string; onboarded?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [copied, setCopied] = useState(false);

  const path = usePathname();

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (isStandalone()) return;
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
    const isMobile = isIOS || /Android|Mobi/.test(ua);
    const inApp = isInAppBrowser(ua);
    const w = window as W;
    const best = (): Mode =>
      inApp ? (isIOS ? "inapp-ios" : "inapp-android") : isIOS ? "ios" : w.__bip ? "android" : "android-manual";

    // Chrome autorise l'installation : bouton « Installer » en un tap (on remplace les instructions manuelles).
    const onBIP = () => {
      setEvt(w.__bip ?? null);
      setMode((m) => (m === "android-manual" ? "android" : m));
    };
    // Demande explicite (paramètres) : on ouvre quoi qu'il arrive.
    const onAsk = () => {
      setEvt(w.__bip ?? null);
      setMode(best());
    };
    if (w.__bip) setEvt(w.__bip);
    const onInstalled = () => setMode(null);
    addEventListener("top10-bip", onBIP);
    addEventListener("top10-install", onAsk);
    addEventListener("appinstalled", onInstalled);
    const cleanup = () => {
      removeEventListener("top10-bip", onBIP);
      removeEventListener("top10-install", onAsk);
      removeEventListener("appinstalled", onInstalled);
    };

    if (!isMobile || !pseudo || path.startsWith("/connexion")) return cleanup;
    if (inApp) {
      // Navigateur Facebook/Messenger/Instagram : on laisse d'abord jouer (checklist terminée ou fermée).
      if (!onboarded || dismissedRecently(3)) return cleanup;
    } else if (dismissedRecently(2)) return cleanup;
    // Dès qu'on est connecté : on propose l'app après un court instant, sans attendre Chrome.
    const t = setTimeout(() => setMode(best()), inApp ? 1500 : 2500);
    return () => {
      clearTimeout(t);
      cleanup();
    };
  }, [pseudo, onboarded, path]);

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
        ) : mode === "android-manual" ? (
          <p>
            Touche <b>⋮</b> en haut à droite de Chrome, puis <b>« Ajouter à l&apos;écran d&apos;accueil »</b> (ou{" "}
            <b>« Installer l&apos;application »</b>).
          </p>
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
              (window as W).__bip = null; // un événement ne sert qu'une fois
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
            {mode === "android" ? "Plus tard" : "OK"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Bouton « Installer l'app » (paramètres) : caché si l'app est déjà installée ou sur ordinateur. */
export function InstallButton() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent;
    setShow(!isStandalone() && (/iPhone|iPad|iPod|Android|Mobi/.test(ua) || (ua.includes("Mac") && "ontouchend" in document)));
  }, []);
  if (!show) return null;
  return (
    <button type="button" className="btn big install-btn" onClick={openInstall}>
      📲 Installer l&apos;app
    </button>
  );
}
