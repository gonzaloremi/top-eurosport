import "server-only";
import { sql, ensureSchema } from "./db";
import { CATEGORIES, PRONO_SLOTS, TIES, TOP, type Category } from "./season";
import { scoreProgressive, type Standing } from "./scoring";
import { allAthletes, makeResolver, toLite, type Athlete } from "./athletes";
import { normalize } from "./search";
import { HISTORY } from "./history";

/** `also` : athlète ex-aequo à la même place (résultats officiels uniquement). */
export type Slot = { id: number | null; name: string; at?: Date; also?: Slot };
export type Slots = Record<Category, Slot[]>;

export function emptySlots(n = TOP): Slots {
  const e = () => Array.from({ length: n }, () => ({ id: null, name: "" }));
  return { monde: e(), france: e() };
}

export async function getResults(season: number): Promise<Slots> {
  await ensureSchema();
  const rows = await sql`SELECT category, position, athlete, athlete_id, revealed_at FROM results WHERE season = ${season}`;
  const r = emptySlots();
  for (const row of rows)
    r[row.category as Category][row.position - 1] = { id: row.athlete_id, name: row.athlete, at: row.revealed_at };
  for (const t of TIES[season] ?? []) {
    const s = r[t.category][t.position - 1];
    if (s?.name) s.also = { id: t.id, name: t.name, at: new Date(t.at) };
  }
  return r;
}

export function hasResults(r: Slots, cat?: Category) {
  const cats = cat ? [cat] : CATEGORIES;
  return cats.some((c) => r[c].some((s) => s.name));
}

export async function getPredictions(userIds: number[], season: number) {
  await ensureSchema();
  const map = new Map<number, Slots>();
  if (userIds.length === 0) return map;
  const rows = await sql`
    SELECT user_id, category, position, athlete, athlete_id FROM predictions
    WHERE season = ${season} AND user_id = ANY(${userIds})`;
  for (const row of rows) {
    if (!map.has(row.user_id)) map.set(row.user_id, emptySlots(PRONO_SLOTS));
    map.get(row.user_id)![row.category as Category][row.position - 1] = { id: row.athlete_id, name: row.athlete };
  }
  return map;
}

export async function getMyLeagues(userId: number) {
  await ensureSchema();
  return sql<{ id: number; name: string; code: string; members: number; owner_id: number }[]>`
    SELECT l.id, l.name, l.code, l.owner_id,
           (SELECT count(*)::int FROM league_members m2 WHERE m2.league_id = l.id) AS members
    FROM leagues l JOIN league_members m ON m.league_id = l.id
    WHERE m.user_id = ${userId}
    ORDER BY l.created_at`;
}

export async function getLeague(code: string) {
  await ensureSchema();
  const [league] = await sql<{ id: number; name: string; code: string; owner_id: number }[]>`
    SELECT id, name, code, owner_id FROM leagues WHERE code = ${code.toUpperCase()}`;
  return league ?? null;
}

export async function getMembers(leagueId: number) {
  return sql<{ id: number; display_name: string }[]>`
    SELECT u.id, u.display_name FROM league_members m JOIN users u ON u.id = m.user_id
    WHERE m.league_id = ${leagueId} ORDER BY m.joined_at`;
}

/** Clé de comparaison : l'athlète du catalogue si connu, sinon le texte normalisé. */
function keyer(athletes: Athlete[]) {
  const resolve = makeResolver(athletes);
  return (s: Slot) => {
    if (!s.name && !s.id) return "";
    const id = s.id ?? resolve(s.name);
    return id ? `a${id}` : `t${normalize(s.name)}`;
  };
}

/** Jour (heure de Paris) d'une révélation : les places dévoilées le même jour forment une « révélation ». */
const parisDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(d);

/** Chaque athlète dévoilé (ex-aequo compris), avec sa place et sa date. */
function entries(results: Slots) {
  return CATEGORIES.flatMap((c) =>
    results[c].flatMap((s, i) =>
      [s, s.also].flatMap((x, k) => (x?.name && x.at ? [{ category: c, position: i + 1, name: x.name, at: x.at, tie: k > 0 || !!s.also, second: k > 0 }] : []))
    )
  );
}

/** Où en est la révélation des tops officiels. */
export function revealState(results: Slots) {
  const per = (c: Category) => {
    const shown = results[c].map((s, i) => (s.name ? i + 1 : 0)).filter(Boolean);
    return { count: shown.length, deepest: shown.length ? Math.min(...shown) : null, complete: shown.length === TOP };
  };
  const days = [...new Set(entries(results).map((e) => parisDay(e.at)))].sort();
  const last = days.at(-1) ?? null;
  return {
    monde: per("monde"),
    france: per("france"),
    started: CATEGORIES.some((c) => results[c].some((s) => s.name)),
    complete: CATEGORIES.every((c) => results[c].every((s) => s.name)),
    /** places dévoilées lors de la dernière révélation */
    latest: entries(results).filter((e) => parisDay(e.at) === last),
    /** la toute dernière place dévoilée */
    last: entries(results)
      .sort((a, b) => +new Date(b.at) - +new Date(a.at) || a.position - b.position)[0] ?? null,
    lastDay: last,
    hasPrevious: days.length > 1,
  };
}

/**
 * Classement progressif : seules les places déjà dévoilées par Eurosport comptent.
 * Les pronos des autres joueurs aux places pas encore dévoilées sont masqués (viewerId voit les siens).
 */
export async function computeStandings(members: { id: number; display_name: string }[], season: number, viewerId?: number) {
  const [results, preds, athletes] = await Promise.all([
    getResults(season),
    getPredictions(
      members.map((m) => m.id),
      season
    ),
    allAthletes(),
  ]);
  const key = keyer(athletes);
  const reveal = revealState(results);
  // une place = un athlète, ou plusieurs ex-aequo
  const official = (c: Category, keep: (s: Slot) => boolean = () => true) =>
    results[c].map((s) => [s, s.also].filter((x): x is Slot => !!x && keep(x)).map(key).filter(Boolean));
  const officialKeys = { monde: official("monde"), france: official("france") };
  // état avant la dernière révélation (places dévoilées un jour antérieur)
  const before = (s: Slot) => !!s.at && parisDay(s.at) !== reveal.lastDay;
  const prevKeys = { monde: official("monde", before), france: official("france", before) };
  const details = new Map<number, Record<Category, ReturnType<typeof scoreProgressive>>>();
  const standings: Standing[] = members.map((m) => {
    // seules les 10 premières places comptent (la réserve reste privée)
    const all = preds.get(m.id) ?? emptySlots();
    const p = { monde: all.monde.slice(0, TOP), france: all.france.slice(0, TOP) };
    const score = (c: Category) => {
      const res = scoreProgressive(p[c].map(key), officialKeys[c]);
      res.details.forEach((d, i) => (d.athlete = d.hidden && m.id !== viewerId ? "" : p[c][i].name));
      return res;
    };
    const prev = (c: Category) => scoreProgressive(p[c].map(key), prevKeys[c]);
    const monde = score("monde");
    const france = score("france");
    details.set(m.id, { monde, france });
    const pm = reveal.hasPrevious ? prev("monde") : null;
    const pf = reveal.hasPrevious ? prev("france") : null;
    return {
      userId: m.id,
      name: m.display_name,
      submitted: p.monde.some((s) => s.name) || p.france.some((s) => s.name),
      monde: monde.total,
      france: france.total,
      total: monde.total + france.total,
      exact: monde.exact + france.exact,
      found: { monde: monde.found, france: france.found, total: monde.found + france.found },
      ...(pm && pf
        ? { prev: { monde: pm.total, france: pf.total, total: pm.total + pf.total, exact: pm.exact + pf.exact,
            found: { monde: pm.found, france: pf.found, total: pm.found + pf.found } } }
        : {}),
    };
  });
  return { standings, details, results, preds, reveal };
}

/** Catalogue pour le sélecteur : les ajouts en attente ne sont visibles que par leur auteur (et l'admin). */
export async function getCatalogLite(viewer?: { id: number; is_admin: boolean }) {
  await ensureSchema();
  return (await allAthletes())
    .filter((a) => a.status === "approved" || viewer?.is_admin || a.created_by === viewer?.id)
    .map(toLite);
}

/** État de la checklist d'accueil (saison en cours, top 10 uniquement). */
export async function getOnboarding(userId: number, season: number) {
  await ensureSchema();
  const [r] = await sql<{ picks: number; owned: string | null; friends: boolean; invited: boolean; closed: boolean; installed: boolean }[]>`
    SELECT
      (SELECT count(*)::int FROM predictions p WHERE p.user_id = u.id AND p.season = ${season} AND p.position <= 10 AND p.athlete <> '') AS picks,
      (SELECT l.code FROM leagues l WHERE l.owner_id = u.id ORDER BY l.created_at LIMIT 1) AS owned,
      EXISTS (SELECT 1 FROM leagues l JOIN league_members m ON m.league_id = l.id
              WHERE l.owner_id = u.id AND m.user_id <> u.id) AS friends,
      u.invited_at IS NOT NULL AS invited,
      u.onboarding_closed_at IS NOT NULL AS closed,
      u.installed_at IS NOT NULL AS installed
    FROM users u WHERE u.id = ${userId}`;
  return {
    picks: r?.picks ?? 0,
    ownedCode: r?.owned ?? null,
    invited: !!r && (r.invited || r.friends),
    /** Le joueur a fermé la checklist : plus de guidage nulle part. */
    closed: !!r?.closed,
    /** L'app a été installée (ou ouverte depuis l'écran d'accueil). */
    installed: !!r?.installed,
  };
}

/**
 * Étape en cours de la checklist (celle qui s'illumine) — même ordre que la checklist :
 * prono → app (téléphone) → ligue → invitations. null si tout est fait ou la checklist fermée.
 */
export function onboardingNext(o: Awaited<ReturnType<typeof getOnboarding>>, mobile: boolean) {
  if (o.closed) return null;
  if (!o.picks) return "prono" as const;
  if (mobile && !o.installed) return "install" as const;
  if (!o.ownedCode) return "league" as const;
  if (!o.invited) return "invite" as const;
  return null;
}

/** Les 3 étapes de « Bien démarrer » sont faites (ou la checklist a été fermée). */
export function onboardingDone(o: Awaited<ReturnType<typeof getOnboarding>>) {
  return o.closed || o.picks > 0 && !!o.ownedCode && o.invited;
}

/**
 * Suggestions rapides quand on touche une case vide : uniquement les tops officiels Eurosport
 * des saisons précédentes (infos publiques), mélangés. Aucun prono des joueurs n'est utilisé,
 * pour ne donner aucun indice sur les choix des autres.
 */
export async function getSuggestions(season: number, max = 12): Promise<Record<Category, number[]>> {
  await ensureSchema();
  const athletes = await allAthletes();
  const byId = new Map(athletes.map((a) => [a.id, a]));
  const resolve = makeResolver(athletes.filter((a) => a.status === "approved"));
  const out = { monde: [] as number[], france: [] as number[] };
  for (const cat of ["monde", "france"] as Category[]) {
    const ok = (id: number | null): id is number => {
      const a = id ? byId.get(id) : undefined;
      return !!a && a.status === "approved" && (cat === "monde" || a.country.trim() === "FR") && !out[cat].includes(a.id);
    };
    for (const y of [season - 1, season - 2])
      for (const n of HISTORY[y]?.[cat] ?? []) {
        const id = resolve(n);
        if (ok(id)) out[cat].push(id);
      }
    // mélange : pas d'ordre qui ressemble à un classement
    for (let i = out[cat].length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[cat][i], out[cat][j]] = [out[cat][j], out[cat][i]];
    }
    out[cat] = out[cat].slice(0, max);
  }
  return out;
}
