import { currentSeason, isLocked } from "@/lib/season";
import { requireUser } from "@/lib/auth";
import { getMyLeagues, getOnboarding } from "@/lib/data";
import { JoinCreate, LeagueTiles } from "../components/leagues";
import { Onboarding } from "../components/onboarding";

export default async function MesLigues() {
  const user = await requireUser();
  const [leagues, onb] = await Promise.all([getMyLeagues(user.id), getOnboarding(user.id, currentSeason())]);
  const needLeague = !isLocked(currentSeason()) && !onb.ownedCode && !onb.closed;
  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <h1>Mes ligues</h1>
        <span className="kicker">{leagues.length} ligue{leagues.length > 1 ? "s" : ""}</span>
      </div>
      <Onboarding userId={user.id} />
      {needLeague ? (
        <>
          <div className="grid2">
            <JoinCreate highlightCreate />
          </div>
          {leagues.length > 0 && <LeagueTiles leagues={leagues} />}
        </>
      ) : (
        <>
          <LeagueTiles leagues={leagues} />
          <div className="grid2">
            <JoinCreate />
          </div>
        </>
      )}
    </>
  );
}
