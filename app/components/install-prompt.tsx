"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createHandoff, markInstalled } from "../actions";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type Mode = "android" | "android-manual" | "ios" | "inapp-ios" | "inapp-android";
type W = Window & { __bip?: BIPEvent | null };

const KEY = "top10-install-dismissed";
/** Une seule proposition automatique par visite (session du navigateur). */
const SESSION_KEY = "top10-install-shown";

function dismissedRecently(hours: number) {
  try {
    const t = Number(localStorage.getItem(KEY) || 0);
    return Date.now() - t < 1000 * 60 * 60 * hours;
  } catch {
    return false;
  }
}

// Navigateurs intégrés (Facebook, Messenger, Instagram, TikTok, Snapchat, LinkedIn…) :
// pas d'« écran d'accueil » ni d'installation possible.
export function isInAppBrowser(ua: string) {
  return /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Instagram|musical_ly|TikTok|Snapchat|LinkedInApp|Line\//i.test(ua);
}

/**
 * Lien qui rouvre l'app dans le vrai navigateur : avec un jeton à usage unique, le joueur y arrive
 * déjà connecté ; sinon page de connexion (pseudo prérempli). Dans les deux cas l'installation est proposée.
 */
function targetUrl(pseudo?: string, token?: string | null) {
  if (token) {
    const u = new URL("/relais", location.origin);
    u.searchParams.set("t", token);
    if (pseudo) u.searchParams.set("u", pseudo);
    return u;
  }
  const u = new URL("/connexion", location.origin);
  u.searchParams.set("next", "/pronos?installer=1");
  u.searchParams.set("installer", "1");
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

export function InstallPrompt({ pseudo, picked = false, installed = false }: { pseudo?: string; picked?: boolean; installed?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [copied, setCopied] = useState(false);
  const [handoff, setHandoff] = useState<string | null>(null);

  const path = usePathname();

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (isStandalone()) {
      // Ouverte depuis l'écran d'accueil : l'étape « Installe l'app » se coche (une fois par joueur).
      if (pseudo) {
        const k = `top10-installed-${pseudo}`;
        let seen = false;
        try {
          seen = localStorage.getItem(k) === "1";
        } catch {}
        if (!seen)
          markInstalled().then(() => {
            try {
              localStorage.setItem(k, "1");
            } catch {}
          }, () => {});
      }
      return;
    }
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
    const onInstalled = () => {
      setMode(null);
      if (pseudo) markInstalled().catch(() => {});
    };
    addEventListener("top10-bip", onBIP);
    addEventListener("top10-install", onAsk);
    addEventListener("appinstalled", onInstalled);
    const cleanup = () => {
      removeEventListener("top10-bip", onBIP);
      removeEventListener("top10-install", onAsk);
      removeEventListener("appinstalled", onInstalled);
    };

    // Arrivée depuis Messenger & co. (« Installer l'app ») : on propose tout de suite, sans condition.
    const params = new URLSearchParams(location.search);
    if (params.has("installer") && !inApp) {
      params.delete("installer");
      const q = params.toString();
      history.replaceState(history.state, "", location.pathname + (q ? `?${q}` : "") + location.hash);
      const t = setTimeout(() => setMode(best()), 400);
      return () => {
        clearTimeout(t);
        cleanup();
      };
    }

    // Proposée à chaque visite d'un joueur connecté qui n'a pas encore installé l'app
    // (y compris quand il revient / se reconnecte), une fois par visite, sans attendre Chrome.
    // Un nouveau joueur sans prono la voit seulement après son 1er prono, pour ne pas le couper.
    if (!isMobile || !pseudo || installed || path.startsWith("/connexion")) return cleanup;
    if (!picked && path.startsWith("/pronos")) return cleanup;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return cleanup;
    } catch {}
    if (dismissedRecently(12)) return cleanup;
    // On laisse la coche de l'étape 1 s'animer, et on n'interrompt pas une saisie en cours :
    // le pop-up arrive quand plus aucun champ n'est actif.
    const start = Date.now();
    let idleSince = 0;
    const iv = setInterval(() => {
      const el = document.activeElement;
      const busy =
        (el instanceof HTMLInputElement && el.type !== "hidden") ||
        el instanceof HTMLTextAreaElement ||
        el instanceof HTMLSelectElement ||
        !!document.querySelector(".modal-card");
      if (busy) idleSince = 0;
      else if (!idleSince) idleSince = Date.now();
      if (idleSince && Date.now() - idleSince >= 1200 && Date.now() - start >= 1800) {
        clearInterval(iv);
        try {
          sessionStorage.setItem(SESSION_KEY, "1");
        } catch {}
        setMode((m) => m ?? best());
      }
    }, 300);
    return () => {
      clearInterval(iv);
      cleanup();
    };
  }, [pseudo, picked, installed, path]);

  // Le jeton est préparé dès l'affichage : le tap sur « Installer l'app » part sans attendre.
  useEffect(() => {
    if ((mode === "inapp-ios" || mode === "inapp-android") && pseudo && !handoff)
      createHandoff().then(setHandoff, () => {});
  }, [mode, pseudo, handoff]);

  function close() {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
    setMode(null);
  }

  function openExternal() {
    const u = targetUrl(pseudo, handoff);
    setHandoff(null); // usage unique : un nouveau sera préparé si besoin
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
  return (
    <div className={`install-sheet${inApp ? " compact" : ""}`} role="dialog" aria-label="Installer l'application">
      {inApp && (
        <button className="install-close" onClick={close} aria-label="Fermer">
          ×
        </button>
      )}
      <img src="/icon-192.png?v=2" alt="" width={56} height={56} />
      <div className="grow">
        <strong>{inApp ? "Installe l'app Top10" : "Installe Top10 sur ton téléphone"}</strong>
        {inApp ? (
          <p>Accès en un tap depuis ton écran d&apos;accueil, comme une vraie app.</p>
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
              📲 Installer l&apos;app
            </button>
            <button className="btn link install-copy" onClick={copy}>
              {copied ? "Lien copié ✔ colle-le dans ton navigateur" : "Ça ne s'ouvre pas ? Copier le lien"}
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
