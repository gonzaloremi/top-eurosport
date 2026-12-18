import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getMyLeagues, getPredictions, getOnboarding, onboardingNext } from "@/lib/data";
import { isMobileRequest } from "@/lib/device";
import { currentSeason, deadline, isLocked, now } from "@/lib/season";
import { JoinCreate, LeagueTiles } from "./components/leagues";
import { Jersey } from "./components/jersey";
import { Countdown } from "./components/countdown";
import { Onboarding } from "./components/onboarding";

export default async function Home() {
  const user = await requireUser();
  const season = currentSeason();
  const locked = isLocked(season);
  const [leagues, preds] = await Promise.all([getMyLeagues(user.id), getPredictions([user.id], season)]);
  const mine = preds.get(user.id);
  const onb = await getOnboarding(user.id, season);
  const filled = mine ? mine.monde.slice(0, 10).filter((x) => x.name).length + mine.france.slice(0, 10).filter((x) => x.name).length : 0;

  return (
    <>
      <div className="hero-grid">
        <section className="game theme-night dots">
          <div className="art" style={{ paddingBottom: 26 }}>
            <div className="jersey-stack">
              <span className="float"><Jersey variant="rainbow" size={70} tilt={-12} number={1} /></span>
              <span className="float d2"><Jersey variant="yellow" size={86} number={1} /></span>
              <span className="float d3"><Jersey variant="blue" size={70} tilt={12} number={1} /></span>
            </div>
            <h1 style={{ maxWidth: "11ch", marginTop: 6, fontSize: user.display_name.length > 9 ? "clamp(1.7rem, 7.5vw, 2.6rem)" : undefined }}>
              {locked ? (
                <>Les jeux sont faits</>
              ) : (
                <>
                  Salut{" "}
                  <span className="nowrap">
                    {user.display_name}
                    <span style={{ color: "var(--yellow)" }}>{"\u00a0"}!</span>
                  </span>
                </>
              )}
            </h1>
            {locked ? (
              <p className="muted" style={{ marginTop: 14, maxWidth: "42ch" }}>
                Pronos fermés. Eurosport dévoile son top 10 place par place : le classement se met à jour à chaque révélation.
              </p>
            ) : (
              <>
                <Countdown deadline={deadline(season).getTime()} serverNow={now().getTime()} />
                <p className="muted small">avant la clôture · 21 déc. 23h59</p>
              </>
            )}
          </div>
          <div className="bar">
            <span className="app-icon">🏆</span>
            <div className="grow">
              <div className="title">Mes pronos</div>
              <div className="sub">
                {filled === 20 ? "Complet · 20/20" : filled ? `${filled}/20` : "Pas encore envoyé"}
              </div>
              <div className="progress" style={{ marginTop: 6, maxWidth: 220 }}>
                <span style={{ width: `${(filled / 20) * 100}%` }} />
              </div>
            </div>
            <Link href="/pronos" className="btn">
              {locked ? "Voir" : filled ? "Modifier" : "Jouer"}
            </Link>
          </div>
        </section>

        <div className="stack" style={{ gap: 22 }}>
          <Onboarding userId={user.id} />
          <JoinCreate createFirst={!locked && !onb.ownedCode && !onb.closed} spotlight={!locked && onboardingNext(onb, await isMobileRequest()) === "league"} />
        </div>
      </div>

      <div className="section-title">
        <h2 style={{ fontSize: "2.2rem" }}>Mes ligues</h2>
        <span className="kicker">{leagues.length} ligue{leagues.length > 1 ? "s" : ""}</span>
      </div>
      <LeagueTiles leagues={leagues} />
    </>
  );
}
