import { sql, ensureSchema } from "@/lib/db";
import type { Category } from "@/lib/season";

/** Top 10 « des joueurs » : pronos additionnés, 1er = 10 pts … 10e = 1 pt (la réserve 11-15 ne compte pas). */
export type CrowdRow = { id: number | null; key: string; name: string; sport: string; country: string; pts: number; voters: number; firsts: number };
export type CrowdTop = { players: Record<Category, number>; top: Record<Category, CrowdRow[]> };

export const crowdPoints = (position: number) => 11 - position;

export async function crowdTop(season: number): Promise<CrowdTop> {
  await ensureSchema();
  const rows = await sql<{ category: Category; id: number | null; key: string; name: string; sport: string | null; country: string | null; pts: number; voters: number; firsts: number }[]>`
    SELECT p.category, min(p.athlete_id) AS id, coalesce(p.athlete_id::text, lower(trim(p.athlete))) AS key,
           coalesce(min(a.display_name), min(p.athlete)) AS name, min(a.sport) AS sport, min(trim(a.country)) AS country,
           sum(11 - p.position)::int AS pts, count(DISTINCT p.user_id)::int AS voters,
           count(DISTINCT p.user_id) FILTER (WHERE p.position = 1)::int AS firsts
    FROM predictions p LEFT JOIN athletes a ON a.id = p.athlete_id
    WHERE p.season = ${season} AND p.position <= 10 AND trim(p.athlete) <> ''
    GROUP BY p.category, coalesce(p.athlete_id::text, lower(trim(p.athlete)))
    ORDER BY pts DESC, voters DESC, firsts DESC, name`;
  const counts = await sql<{ category: Category; n: number }[]>`
    SELECT category, count(DISTINCT user_id)::int AS n FROM predictions
    WHERE season = ${season} AND position <= 10 AND trim(athlete) <> '' GROUP BY category`;
  const top = { monde: [] as CrowdRow[], france: [] as CrowdRow[] };
  for (const r of rows) {
    if (top[r.category].length < 10) top[r.category].push({ ...r, sport: r.sport ?? "", country: r.country ?? "" });
  }
  const players = { monde: 0, france: 0 };
  for (const c of counts) players[c.category] = c.n;
  return { players, top };
}
