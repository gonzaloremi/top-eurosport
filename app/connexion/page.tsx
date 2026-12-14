import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { KNOWN_COOKIE, getUser } from "@/lib/auth";
import { safeNext } from "@/lib/safe-next";
import { sql, ensureSchema } from "@/lib/db";
import { currentSeason, timeLeft } from "@/lib/season";
import { login, register } from "../actions";
import { AuthForm } from "../components/forms";
import { Jersey } from "../components/jersey";

export default async function Connexion({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[]; next?: string | string[]; src?: string | string[]; u?: string | string[] }>;
}) {
  const sp = await searchParams;
  const mode = typeof sp.mode === "string" ? sp.mode : undefined;
  const next = safeNext(sp.next);
  const src = typeof sp.src === "string" ? sp.src.slice(0, 30) : undefined;
  const u = typeof sp.u === "string" ? sp.u.slice(0, 40) : undefined;
  if (await getUser()) redirect(next);
  await ensureSchema();
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM users`;
  // Nouveau venu (jamais connecté sur cet appareil, lien partagé nu) : on ouvre directement « Créer un compte »
  const known = (await cookies()).has(KNOWN_COOKIE) || !!u;
  const isRegister = mode === "inscription" || (!mode && !known);
  const q = (m?: string) =>
    `/connexion?${new URLSearchParams({ ...(m ? { mode: m } : {}), ...(next !== "/" ? { next } : {}), ...(src ? { src } : {}) })}`;
  return (
    <div className="hero-grid" style={{ alignItems: "start" }}>
      <section className="game theme-night dots login-hero">
        <div className="art login-art" style={{ minHeight: 360, paddingBottom: 30 }}>
          <div className="kicker">Le jeu de fin d&apos;année</div>
          <h1 style={{ fontSize: "clamp(2.6rem, 7vw, 4.4rem)", marginTop: 8, maxWidth: "11ch" }}>
            Devine le <span className="nowrap" style={{ color: "var(--yellow)" }}>top 10</span> Eurosport de l&apos;année
          </h1>
          <p className="muted" style={{ marginTop: 14, maxWidth: "38ch" }}>
            Classe les 10 sportifs Monde et France de l&apos;année. Verdict Eurosport fin décembre.
          </p>
          <p className="muted small" style={{ marginTop: 8 }}>
            {n > 1 ? `${n} joueurs déjà inscrits · ` : ""}clôture dans {timeLeft(currentSeason())}
          </p>
          <div className="row login-jerseys" style={{ marginTop: 26, gap: 4, alignItems: "flex-end" }}>
            <span className="float"><Jersey variant="rainbow" size={84} tilt={-10} number="M" /></span>
            <span className="float d2"><Jersey variant="yellow" size={104} number="1" /></span>
            <span className="float d3"><Jersey variant="blue" size={84} tilt={10} number="F" /></span>
          </div>
        </div>
        <div className="bar">
          <span className="app-icon">🏁</span>
          <div className="grow">
            <div className="title">3 maillots à gagner</div>
            <div className="sub">Arc-en-ciel · Bleu · Jaune</div>
          </div>
        </div>
      </section>
      <section className="card">
        <div className="tabs">
          <Link href={q("connexion")} className={!isRegister ? "active" : ""}>
            Connexion
          </Link>
          <Link href={q("inscription")} className={isRegister ? "active" : ""}>
            Créer un compte
          </Link>
        </div>
        {isRegister ? (
          <AuthForm key="r" action={register} mode="register" next={next} src={src} />
        ) : (
          <>
            <AuthForm key="l" action={login} mode="login" next={next} defaultName={u} />
            <p className="small" style={{ marginTop: 12, textAlign: "center" }}>
              <Link href="/mot-de-passe-oublie">Mot de passe oublié ?</Link>
            </p>
          </>
        )}
      </section>
    </div>
  );
}
