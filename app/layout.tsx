import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { getUser } from "@/lib/auth";
import { getOnboarding } from "@/lib/data";
import { currentSeason } from "@/lib/season";
import { changeEmail, logout } from "./actions";
import { EmailPrompt } from "./components/email-prompt";
import { InstallPrompt } from "./components/install-prompt";
import { ActivityPing } from "./components/activity-ping";
import { NavTabs } from "./components/nav-tabs";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL("https://top-eurosport.vercel.app"),
  title: "Top 10 de l'année",
  description: "Devine les tops 10 Eurosport France et Monde de l'année entre amis et en famille.",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "Top 10 de l'année",
    title: "Devine le top 10 Eurosport de l'année 🏆",
    description: "Monde + France : fais tes pronos avant le 21 décembre et défie tes amis.",
    images: [{ url: "/og.png?v=1", width: 1200, height: 630, alt: "Top 10 – Devine le top 10 Eurosport de l'année" }],
  },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: "Top10", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/favicon-32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48.png?v=2", sizes: "48x48", type: "image/png" },
      { url: "/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png?v=2",
  },
};
export const viewport: Viewport = { themeColor: "#eceae4", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  // Le bandeau « ouvre dans Chrome/Safari » n'arrive qu'une fois la checklist d'accueil terminée.
  // L'installation est proposée une fois le premier prono saisi (étape 2 de la checklist).
  const ob = user ? await getOnboarding(user.id, currentSeason()).catch(() => null) : null;
  const picked = !!ob && ob.picks > 0;
  const installed = !!ob?.installed;
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Anton&family=Inter:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,900&display=swap"
        />
        {/* Chrome peut proposer l'installation avant que React soit prêt : on garde l'événement de côté. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__bip=e;dispatchEvent(new Event('top10-bip'))});",
          }}
        />
      </head>
      <body>
        <header className="topbar">
          <Link href="/" className="wordmark">
            <span className="mark badge" aria-label="Top 10">
              <span className="mark-txt">Top 10</span>
              <span className="mark-bands" aria-hidden />
              <span className="snow" aria-hidden>
                {Array.from({ length: 9 }, (_, i) => (
                  <i key={i} />
                ))}
                <b className="drift" />
              </span>
            </span>
          </Link>
          {user && (
            <div className="user-box">
              {(
                <Link href="/compte" className="pill ghost admin-link" title="Paramètres" aria-label="Paramètres">
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
                  </svg>
                </Link>
              )}
                <form action={logout}>
                <button className="pill ghost" title="Se déconnecter" aria-label={`Se déconnecter (${user.display_name})`}>
                  <span className="pill-name">{user.display_name}</span>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                    <path d="M12 3v8" />
                    <path d="M6.3 6.8a8 8 0 1 0 11.4 0" />
                  </svg>
                </button>
              </form>
            </div>
          )}
        </header>
        {user && (
          <div className="nav-wrap">
            <NavTabs />
          </div>
        )}
        <main>
          {children}
        </main>
        <footer>
          <span>
            <b>3 pts</b> bonne place · <b>1 pt</b> dans le top 10 mal placé
          </span>
          <span>
            <Link href="/regles">Règles</Link> · <Link href="/palmares">Top Eurosport</Link>
          </span>
          <span className="credits">Idée originale et règles du jeu : Thim Baroudel 🏆</span>
        </footer>
        <InstallPrompt pseudo={user?.username} picked={picked} installed={installed} />
        {user && <ActivityPing userId={user.id} />}
        {user && !user.email && <EmailPrompt action={changeEmail} />}
      </body>
    </html>
  );
}
