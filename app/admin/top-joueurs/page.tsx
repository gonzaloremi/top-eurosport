import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { crowdTop } from "@/lib/crowd";
import { currentSeason } from "@/lib/season";
import { CrowdReveal } from "./reveal";

export const dynamic = "force-dynamic";

export default async function TopJoueurs({ searchParams }: { searchParams: Promise<{ saison?: string }> }) {
  await requireAdmin();
  const season = Number((await searchParams).saison) || currentSeason();
  const { players, top } = await crowdTop(season);
  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <div>
          <div className="kicker">Espace admin · saison {season}</div>
          <h1>Le top 10 des joueurs</h1>
        </div>
        <Link href="/admin" className="pill">← Admin</Link>
      </div>
      <p className="muted" style={{ margin: "-4px 2px 18px" }}>
        Tous les pronos additionnés : un athlète mis 1er vaut 10 points, 2e 9 points… 10e 1 point. La réserve ne compte pas.
        À égalité, le plus souvent cité passe devant. Mode présentation ; la page publique est sur <Link href="/top-joueurs">/top-joueurs</Link>.
      </p>
      <CrowdReveal top={top} players={players} />
    </>
  );
}
