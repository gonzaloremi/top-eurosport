"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, ensureSchema } from "@/lib/db";
import { createSession, destroySession, getUser, requireUser, requireAdmin } from "@/lib/auth";
import { CATEGORIES, PRONO_SLOTS, TOP, currentSeason, forcedFrozen, isLocked, now as clock, type Category } from "@/lib/season";
import { normalize, type Lite } from "@/lib/search";
import { displayName, insertAthlete, mergeAthletes, toLite } from "@/lib/athletes";
import { safeNext } from "@/lib/safe-next";
import { cleanPseudo, isValidPseudo } from "@/lib/pseudo";
import { cleanEmail, hashToken, isValidEmail, newToken, sendMail } from "@/lib/email";
import { cookies, headers } from "next/headers";
import { SRC_COOKIE, VISITOR_COOKIE, cleanSource, slugify } from "@/lib/campaign";
import { getPredictions, getResults, emptySlots } from "@/lib/data";
import { frozenSlots, revealedIn, sameAthlete } from "@/lib/freeze";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** Identifiant entier positif valide pour Postgres (sinon 0). */
const intId = (v: string) => (/^\d{1,9}$/.test(v) ? Number(v) : 0);

// ---------- Comptes ----------

export async function register(_: FormState, fd: FormData): Promise<FormState> {
  await ensureSchema();
  const displayName = cleanPseudo(str(fd, "name"));
  const username = displayName;
  const password = String(fd.get("password") ?? "");
  const next = safeNext(str(fd, "next"));
  if (!isValidPseudo(displayName))
    return { error: "Pseudo : 2 à 20 caractères, minuscules, chiffres, _ - . (ex : jean_dupont)." };
  const email = cleanEmail(str(fd, "email"));
  if (!isValidEmail(email)) return { error: "Adresse e-mail invalide." };
  if (password.length < 4) return { error: "Mot de passe trop court (4 caractères minimum)." };
  const [exists] = await sql`SELECT 1 FROM users WHERE username = ${username}`;
  if (exists) return { error: "Ce pseudo est déjà pris." };
  const [mailTaken] = await sql`SELECT 1 FROM users WHERE lower(email) = ${email}`;
  if (mailTaken) return { error: "Un compte existe déjà avec cet e-mail. Connecte-toi (mot de passe oublié ? lien sous le formulaire)." };
  const hash = await bcrypt.hash(password, 10);
  // Provenance : ?src= du lien, sinon le dernier lien de campagne cliqué (cookie 30 jours)
  const jar = await cookies();
  const source = cleanSource(str(fd, "src")) || cleanSource(jar.get(SRC_COOKIE)?.value ?? "") || null;
  let user;
  try {
    // le tout premier compte devient admin
    [user] = await sql`
      INSERT INTO users (username, display_name, password_hash, email, is_admin, source)
      VALUES (${username}, ${displayName}, ${hash}, ${email}, NOT EXISTS (SELECT 1 FROM users),
              ${source})
      RETURNING id`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "Ce pseudo ou cet e-mail est déjà pris." };
    throw e;
  }
  const visitor = jar.get(VISITOR_COOKIE)?.value;
  if (visitor) await sql`UPDATE link_clicks SET user_id = ${user.id} WHERE visitor = ${visitor} AND user_id IS NULL`;
  if (jar.has(SRC_COOKIE)) jar.delete(SRC_COOKIE);
  await createSession(user.id);
  // Nouvel inscrit : directement sur ses pronos, avec la carte de bienvenue
  redirect(next === "/" || next === "/pronos" ? "/pronos?bienvenue=tous" : next);
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  await ensureSchema();
  const raw = str(fd, "name");
  const password = String(fd.get("password") ?? "");
  const next = safeNext(str(fd, "next"));
  // on accepte le pseudo ou l'adresse e-mail
  const [user] = raw.includes("@")
    ? await sql`SELECT id, password_hash FROM users WHERE lower(email) = ${cleanEmail(raw)}`
    : await sql`SELECT id, password_hash FROM users WHERE username = ${cleanPseudo(raw)}`;
  if (!user || !(await bcrypt.compare(password, user.password_hash)))
    return { error: "Identifiant ou mot de passe incorrect." };
  await createSession(user.id);
  // Reconnexion : le pop-up d'installation est proposé une fois (cookie lu puis effacé côté client).
  (await cookies()).set("top10-just-logged", "1", { path: "/", maxAge: 120, sameSite: "lax" });
  redirect(next);
}

export async function logout() {
  await destroySession();
  redirect("/connexion");
}


// ---------- Ligues ----------

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // sans I ni O pour éviter les confusions

export async function createLeague(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = str(fd, "name");
  if (name.length < 2 || name.length > 40) return { error: "Nom de ligue : 2 à 40 caractères." };
  let code = "";
  for (let attempt = 0; attempt < 20; attempt++) {
    code = Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");
    const [taken] = await sql`SELECT 1 FROM leagues WHERE code = ${code}`;
    if (!taken) break;
  }
  const [league] = await sql`
    INSERT INTO leagues (name, code, owner_id) VALUES (${name}, ${code}, ${user.id}) RETURNING id`;
  await sql`INSERT INTO league_members (league_id, user_id) VALUES (${league.id}, ${user.id})`;
  redirect(`/ligue/${code}`);
}

export async function joinLeague(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const code = str(fd, "code").toUpperCase().replace(/[^A-Z]/g, "");
  if (code.length !== 4) return { error: "Le code fait 4 lettres." };
  const [league] = await sql`SELECT id FROM leagues WHERE code = ${code}`;
  if (!league) return { error: `Aucune ligue avec le code ${code}.` };
  await sql`INSERT INTO league_members (league_id, user_id) VALUES (${league.id}, ${user.id})
            ON CONFLICT DO NOTHING`;
  // Pronos pas encore complets (ex. nouvel inscrit) : on l'emmène directement les faire
  const season = currentSeason();
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM predictions
                            WHERE user_id = ${user.id} AND season = ${season} AND position <= ${TOP}`;
  if (!isLocked(season) && n < 20) redirect(`/pronos?bienvenue=${code}`);
  redirect(`/ligue/${code}`);
}

export async function leaveLeague(fd: FormData) {
  const user = await requireUser();
  const code = str(fd, "code").toUpperCase();
  const [league] = await sql`SELECT id, owner_id FROM leagues WHERE code = ${code}`;
  if (!league) redirect("/");
  await sql`DELETE FROM league_members WHERE league_id = ${league.id} AND user_id = ${user.id}`;
  // supprime la ligue seulement si elle est vide (en une requête, sans course avec un nouvel arrivant)
  await sql`DELETE FROM leagues WHERE id = ${league.id}
            AND NOT EXISTS (SELECT 1 FROM league_members WHERE league_id = ${league.id})`;
  redirect("/ligues");
}

// ---------- Pronostics ----------

type SlotIn = { id: number | null; name: string };

async function readSlots(fd: FormData, prefix: string, n: number): Promise<SlotIn[] | string> {
  const raw = Array.from({ length: n }, (_, i) => str(fd, `${prefix}-${i + 1}`));
  const ids = raw.map(intId).filter(Boolean);
  const rows = ids.length
    ? await sql`SELECT id, display_name, country FROM athletes WHERE id = ANY(${ids})`
    : [];
  const names = new Map(rows.map((r) => [r.id as number, r.display_name as string]));
  const countries = new Map(rows.map((r) => [r.id as number, String(r.country).trim()]));
  const out: SlotIn[] = [];
  for (const v of raw) {
    if (!v) out.push({ id: null, name: "" });
    else if (intId(v)) {
      const name = names.get(intId(v));
      if (!name) return "Un des athlètes choisis n'existe plus, recharge la page.";
      if (prefix === "france" && countries.get(intId(v)) !== "FR")
        return `Top France : « ${name} » n'est pas français.`;
      out.push({ id: intId(v), name });
    } else if (v.startsWith("txt:")) out.push({ id: null, name: v.slice(4).slice(0, 60) });
    else return "Valeur invalide.";
  }
  return out;
}

function checkDuplicates(list: SlotIn[], label: string): string | null {
  const seen = new Map<string, number>();
  for (let i = 0; i < list.length; i++) {
    const k = list[i].id ? `a${list[i].id}` : normalize(list[i].name) ? `t${normalize(list[i].name)}` : "";
    if (!k) continue;
    if (seen.has(k)) return `${label} : « ${list[i].name} » apparaît deux fois (places ${seen.get(k)! + 1} et ${i + 1}).`;
    seen.set(k, i);
  }
  return null;
}

async function readBoth(fd: FormData, n: number) {
  const monde = await readSlots(fd, "monde", n);
  if (typeof monde === "string") return monde;
  const france = await readSlots(fd, "france", n);
  if (typeof france === "string") return france;
  const lists: Record<Category, SlotIn[]> = { monde, france };
  for (const c of CATEGORIES) {
    const dup = checkDuplicates(lists[c], c === "monde" ? "Top Monde" : "Top France");
    if (dup) return dup;
  }
  return lists;
}

export async function savePredictions(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const season = currentSeason();
  if (isLocked(season)) return { error: "Trop tard ! Les pronostics sont fermés depuis le 21 décembre." };
  const lists = await readBoth(fd, PRONO_SLOTS);
  if (typeof lists === "string") return { error: lists };
  // Places déjà dévoilées par Eurosport : figées (on garde l'ancien choix), athlètes dévoilés non ajoutables.
  const [official, before] = await Promise.all([getResults(season), getPredictions([user.id], season)]);
  const mine = before.get(user.id) ?? emptySlots(PRONO_SLOTS);
  for (const c of CATEGORIES) {
    const revealed = revealedIn(official[c]);
    const forced = forcedFrozen(season)[c];
    if (!revealed.length && !forced.length) continue;
    const frozen = frozenSlots(mine[c], official[c], TOP, forced);
    for (let i = 0; i < PRONO_SLOTS; i++) {
      if (frozen[i]) lists[c][i] = { id: mine[c][i].id, name: mine[c][i].name };
      else {
        const hit = revealed.find((r) => sameAthlete(r, lists[c][i]));
        if (hit) return { error: `${hit.name} a déjà été dévoilé·e par Eurosport : impossible de l'ajouter maintenant.` };
      }
    }
    const dup = checkDuplicates(lists[c], c === "monde" ? "Top Monde" : "Top France");
    if (dup) return { error: dup };
  }
  await sql.begin(async (tx) => {
    // sérialise deux enregistrements simultanés du même joueur (2 onglets / 2 appareils)
    await tx`SELECT 1 FROM users WHERE id = ${user.id} FOR UPDATE`;
    await tx`DELETE FROM predictions WHERE user_id = ${user.id} AND season = ${season}`;
    for (const c of CATEGORIES)
      for (let i = 0; i < PRONO_SLOTS; i++) {
        const s = lists[c][i];
        if (!s.name) continue;
        await tx`INSERT INTO predictions (user_id, season, category, position, athlete, athlete_id)
                 VALUES (${user.id}, ${season}, ${c}, ${i + 1}, ${s.name}, ${s.id})`;
      }
  });
  revalidatePath("/", "layout");
  const missing = CATEGORIES.reduce((n, c) => n + lists[c].slice(0, TOP).filter((a) => !a.name).length, 0);
  const vague = CATEGORIES.reduce((n, c) => n + lists[c].slice(0, TOP).filter((a) => a.name && !a.id).length, 0);
  return {
    ok: vague
      ? `Enregistré · ${vague} nom(s) à choisir dans la liste`
      : missing
        ? `Enregistré · ${20 - missing}/20`
        : "Enregistré · 20/20",
  };
}

// ---------- Catalogue d'athlètes ----------

export type ProposeResult = { error?: string; athlete?: Lite };

export async function proposeAthlete(fd: FormData): Promise<ProposeResult> {
  const user = await requireUser();
  const first = str(fd, "first_name").slice(0, 40);
  const last = str(fd, "last_name").slice(0, 40);
  const sport = str(fd, "sport").slice(0, 40);
  const gender = str(fd, "gender") === "F" ? "F" : "M";
  const country = str(fd, "country").toUpperCase();
  if (last.length < 2) return { error: "Indique au moins le nom de famille." };
  if (sport.length < 2) return { error: "Indique le sport." };
  if (!/^[A-Z]{2}$/.test(country)) return { error: "Pays invalide." };
  const a = await insertAthlete({
    first_name: first, last_name: last, sport, gender, country,
    in_intl: country !== "FR", in_fr: country === "FR",
    status: user.is_admin ? "approved" : "pending", created_by: user.id,
  });
  revalidatePath("/admin");
  return { athlete: toLite(a) };
}

// ---------- Admin : résultats officiels ----------

export async function saveResults(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const season = Number(str(fd, "season"));
  if (!Number.isInteger(season) || season < 2000 || season > 2100) return { error: "Saison invalide." };
  const lists = await readBoth(fd, TOP);
  if (typeof lists === "string") return { error: lists };
  await sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(727211)`;
    // une place déjà dévoilée garde sa date de révélation (sert au « depuis la dernière révélation »)
    const before = new Map(
      (await tx<{ category: string; position: number; athlete: string; revealed_at: Date }[]>`
        SELECT category, position, athlete, revealed_at FROM results WHERE season = ${season}`).map((r) => [
        `${r.category}-${r.position}`,
        r,
      ])
    );
    await tx`DELETE FROM results WHERE season = ${season}`;
    for (const c of CATEGORIES)
      for (let i = 0; i < 10; i++) {
        const s = lists[c][i];
        if (!s.name) continue;
        const prev = before.get(`${c}-${i + 1}`);
        const at = prev && prev.athlete === s.name ? prev.revealed_at : clock();
        await tx`INSERT INTO results (season, category, position, athlete, athlete_id, revealed_at)
                 VALUES (${season}, ${c}, ${i + 1}, ${s.name}, ${s.id}, ${at})`;
      }
  });
  revalidatePath("/", "layout");
  return { ok: `Top 10 officiels ${season} enregistrés ✔︎` };
}

export async function approveAthlete(fd: FormData) {
  await requireAdmin();
  await sql`UPDATE athletes SET status = 'approved' WHERE id = ${intId(str(fd, "id"))}`;
  revalidatePath("/", "layout");
  redirect("/admin#revue");
}

export async function editAthlete(fd: FormData) {
  await requireAdmin();
  const id = intId(str(fd, "id"));
  const first = str(fd, "first_name").slice(0, 40);
  const last = str(fd, "last_name").slice(0, 40);
  const display = displayName(first, last);
  const [clash] = await sql`SELECT id FROM athletes WHERE search_key = ${normalize(display)} AND id <> ${id}
                            AND sport = (SELECT sport FROM athletes WHERE id = ${id})`;
  // l'orthographe corrigée correspond à un athlète existant : on fusionne
  if (id && clash) await mergeAthletes(id, clash.id);
  else if (id && last.length >= 2) {
    await sql`UPDATE athletes SET first_name = ${first}, last_name = ${last}, display_name = ${display},
              search_key = ${normalize(display)}, last_key = ${normalize(last)}, status = 'approved'
              WHERE id = ${id}`;
    await sql`UPDATE predictions SET athlete = ${display} WHERE athlete_id = ${id}`;
    await sql`UPDATE results SET athlete = ${display} WHERE athlete_id = ${id}`;
  }
  revalidatePath("/", "layout");
  redirect("/admin#revue");
}

export async function mergeAthlete(fd: FormData) {
  await requireAdmin();
  const from = intId(str(fd, "from"));
  const to = intId(str(fd, "to"));
  if (from && to) await mergeAthletes(from, to);
  revalidatePath("/", "layout");
  redirect("/admin#revue");
}

export async function deleteAthlete(fd: FormData) {
  await requireAdmin();
  const id = intId(str(fd, "id"));
  const [used] = await sql`
    SELECT 1 FROM predictions WHERE athlete_id = ${id} UNION SELECT 1 FROM results WHERE athlete_id = ${id} LIMIT 1`;
  if (!used) await sql`DELETE FROM athletes WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/admin/catalogue");
}

/** Rattache un nom saisi en texte libre (anciens pronos) à un athlète du catalogue. */
export async function linkLegacy(fd: FormData) {
  await requireAdmin();
  const text = str(fd, "text");
  const id = intId(str(fd, "athlete_id"));
  if (!text || !id) redirect("/admin#revue");
  const [a] = await sql`SELECT display_name FROM athletes WHERE id = ${id}`;
  if (a) {
    await sql`UPDATE predictions SET athlete_id = ${id}, athlete = ${a.display_name} WHERE athlete_id IS NULL AND athlete = ${text}`;
    await sql`UPDATE results SET athlete_id = ${id}, athlete = ${a.display_name} WHERE athlete_id IS NULL AND athlete = ${text}`;
  }
  revalidatePath("/", "layout");
  redirect("/admin#revue");
}

export async function setAdmin(fd: FormData) {
  await requireAdmin();
  const id = intId(str(fd, "userId"));
  const value = str(fd, "value") === "1";
  await sql`UPDATE users SET is_admin = ${value} WHERE id = ${id}`;
  redirect("/admin#joueurs");
}

// ---------- Accès analytique ----------

export async function rotateAnalyticsToken(_: FormState): Promise<FormState> {
  await requireAdmin();
  const { randomBytes, createHash } = await import("crypto");
  const token = `t10_${randomBytes(24).toString("hex")}`;
  const hash = createHash("sha256").update(token).digest("hex");
  await sql`INSERT INTO settings (key, value) VALUES ('analytics_token_hash', ${hash})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
  return { ok: token };
}

// ---------- Admin : liens de campagne ----------

export async function createCampaignLink(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 2) return { error: "Donne un nom au lien (ex : Groupe Ski passion – post 1)." };
  const base = slugify(name);
  const taken = new Set(
    (await sql<{ slug: string }[]>`SELECT slug FROM campaign_links WHERE slug = ${base} OR slug LIKE ${base + "-%"}`).map((r) => r.slug)
  );
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  await sql`INSERT INTO campaign_links (slug, name, created_by) VALUES (${slug}, ${name}, ${me.id})`;
  revalidatePath("/admin");
  return { ok: slug };
}

export async function renameCampaignLink(fd: FormData) {
  await requireAdmin();
  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 80);
  const id = intId(str(fd, "id"));
  if (name.length >= 2 && id) await sql`UPDATE campaign_links SET name = ${name} WHERE id = ${id}`;
  revalidatePath("/admin");
}

// ---------- Admin : joueurs ----------

export async function adminRemoveMember(fd: FormData) {
  await requireAdmin();
  const userId = intId(str(fd, "userId"));
  const leagueId = intId(str(fd, "leagueId"));
  await sql.begin(async (tx) => {
    await tx`DELETE FROM league_members WHERE league_id = ${leagueId} AND user_id = ${userId}`;
    // si le retiré était le créateur, la ligue passe au plus ancien membre restant
    await tx`UPDATE leagues SET owner_id = (
               SELECT user_id FROM league_members WHERE league_id = ${leagueId} ORDER BY joined_at LIMIT 1)
             WHERE id = ${leagueId} AND owner_id = ${userId}
               AND EXISTS (SELECT 1 FROM league_members WHERE league_id = ${leagueId})`;
    await tx`DELETE FROM leagues WHERE id = ${leagueId}
             AND NOT EXISTS (SELECT 1 FROM league_members WHERE league_id = ${leagueId})`;
  });
  revalidatePath("/", "layout");
  redirect("/admin#joueurs");
}

export async function adminDeleteUser(fd: FormData) {
  const me = await requireAdmin();
  const userId = intId(str(fd, "userId"));
  if (!userId || userId === me.id) redirect("/admin#joueurs");
  await sql.begin(async (tx) => {
    // les ligues qu'il a créées passent au plus ancien autre membre (sinon elles disparaissent avec lui)
    await tx`UPDATE leagues l SET owner_id = (
               SELECT m.user_id FROM league_members m
               WHERE m.league_id = l.id AND m.user_id <> ${userId} ORDER BY m.joined_at LIMIT 1)
             WHERE l.owner_id = ${userId}
               AND EXISTS (SELECT 1 FROM league_members m WHERE m.league_id = l.id AND m.user_id <> ${userId})`;
    await tx`UPDATE athletes SET created_by = NULL WHERE created_by = ${userId}`;
    await tx`DELETE FROM users WHERE id = ${userId}`; // pronos et adhésions supprimés en cascade
  });
  revalidatePath("/", "layout");
  redirect("/admin#joueurs");
}

// ---------- Paramètres du compte ----------

export async function changePseudo(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const name = cleanPseudo(str(fd, "name"));
  if (!isValidPseudo(name))
    return { error: "Pseudo : 2 à 20 caractères, minuscules, chiffres, _ - . (ex : jean_dupont)." };
  if (name === user.username) return { ok: "C'est déjà ton pseudo." };
  try {
    await sql`UPDATE users SET username = ${name}, display_name = ${name} WHERE id = ${user.id}`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "Ce pseudo est déjà pris." };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: `Pseudo changé : ${name}` };
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (next.length < 4) return { error: "Nouveau mot de passe trop court (4 caractères minimum)." };
  const [row] = await sql`SELECT password_hash FROM users WHERE id = ${user.id}`;
  if (!row || !(await bcrypt.compare(current, row.password_hash))) return { error: "Mot de passe actuel incorrect." };
  await sql`UPDATE users SET password_hash = ${await bcrypt.hash(next, 10)} WHERE id = ${user.id}`;
  return { ok: "Mot de passe changé." };
}

/** Checklist d'accueil : l'utilisateur a partagé / copié une invitation. */
export async function markInvited() {
  const user = await requireUser();
  await sql`UPDATE users SET invited_at = now() WHERE id = ${user.id} AND invited_at IS NULL`;
}

/** Activité (DAU/WAU) : une visite du joueur connecté, enregistrée au jour (heure de Paris). */
export async function ping(via: string): Promise<void> {
  const user = await getUser();
  if (!user) return;
  const v = ["app", "mobile", "ordi", "integre"].includes(via) ? via : "ordi";
  await sql`
    INSERT INTO user_days (user_id, day, via) VALUES (${user.id}, (now() AT TIME ZONE 'Europe/Paris')::date, ${v})
    ON CONFLICT (user_id, day) DO UPDATE
      SET visits = user_days.visits + 1, last_at = now(),
          via = CASE WHEN EXCLUDED.via = 'app' THEN 'app' ELSE user_days.via END`;
}

/** L'app est installée sur l'écran d'accueil (étape 4 de la checklist). */
export async function markInstalled() {
  const user = await requireUser();
  await sql`UPDATE users SET installed_at = now() WHERE id = ${user.id} AND installed_at IS NULL`;
  revalidatePath("/", "layout");
}

/** Ferme la checklist « Bien démarrer » pour de bon. */
export async function closeOnboarding() {
  const user = await requireUser();
  await sql`UPDATE users SET onboarding_closed_at = now() WHERE id = ${user.id}`;
  revalidatePath("/", "layout");
}

export async function changeEmail(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const email = cleanEmail(str(fd, "email"));
  if (!isValidEmail(email)) return { error: "Adresse e-mail invalide." };
  try {
    await sql`UPDATE users SET email = ${email} WHERE id = ${user.id}`;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") return { error: "Cette adresse est déjà utilisée par un autre compte." };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: "E-mail enregistré." };
}

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
}

/** Crée un lien de réinitialisation valable 1 h. */
async function resetLink(userId: number) {
  const { token, hash } = newToken();
  await sql`INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (${hash}, ${userId}, now() + interval '1 hour')`;
  return `${await origin()}/reinitialiser?t=${token}`;
}

export async function requestReset(_: FormState, fd: FormData): Promise<FormState> {
  await ensureSchema();
  const email = cleanEmail(str(fd, "email"));
  if (!isValidEmail(email)) return { error: "Adresse e-mail invalide." };
  const done = { ok: "Si un compte existe avec cette adresse, un e-mail vient de partir. Pense à regarder les spams." };
  const [user] = await sql`SELECT id, username FROM users WHERE lower(email) = ${email}`;
  if (!user) return done;
  // 3 demandes max par heure et par compte
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM password_resets WHERE user_id = ${user.id} AND created_at > now() - interval '1 hour'`;
  if (n >= 3) return done;
  const link = await resetLink(user.id);
  const sent = await sendMail(
    email,
    "Top10 · nouveau mot de passe",
    `Salut ${user.username} !\n\nPour choisir un nouveau mot de passe, ouvre ce lien (valable 1 heure) :\n${link}\n\nTon pseudo : ${user.username}\n\nSi tu n'as rien demandé, ignore ce message.`
  );
  if (!sent) return { error: "L'envoi d'e-mails n'est pas encore activé. Demande à l'organisateur un lien de réinitialisation." };
  return done;
}

export async function resetPassword(_: FormState, fd: FormData): Promise<FormState> {
  await ensureSchema();
  const token = str(fd, "t");
  const password = String(fd.get("password") ?? "");
  if (password.length < 4) return { error: "Mot de passe trop court (4 caractères minimum)." };
  const [row] = await sql`
    UPDATE password_resets SET used_at = now()
    WHERE token_hash = ${hashToken(token)} AND used_at IS NULL AND expires_at > now()
    RETURNING user_id`;
  if (!row) return { error: "Lien expiré ou déjà utilisé. Refais une demande." };
  await sql`UPDATE users SET password_hash = ${await bcrypt.hash(password, 10)} WHERE id = ${row.user_id}`;
  await createSession(row.user_id);
  redirect("/");
}

/**
 * Lien à usage unique (15 min) pour retrouver sa session en sortant du navigateur de
 * Messenger/Facebook/Instagram vers Chrome ou Safari, où l'app peut s'installer.
 */
export async function createHandoff(): Promise<string> {
  const user = await requireUser();
  const { token, hash } = newToken();
  await sql`DELETE FROM login_handoffs WHERE expires_at < now()`;
  await sql`INSERT INTO login_handoffs (token_hash, user_id, expires_at)
            VALUES (${hash}, ${user.id}, now() + interval '15 minutes')`;
  return token;
}

/** Admin : lien de réinitialisation à envoyer soi-même à un joueur. */
export async function adminResetLink(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = intId(str(fd, "user"));
  const [u] = await sql`SELECT id FROM users WHERE id = ${id}`;
  if (!u) return { error: "Joueur introuvable." };
  return { ok: await resetLink(u.id) };
}

/** Admin : ajoute un joueur à une ligue par son code. */
export async function adminAddMember(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const userId = intId(str(fd, "userId"));
  const code = str(fd, "code").toUpperCase();
  const [league] = await sql`SELECT id, name FROM leagues WHERE code = ${code}`;
  if (!league) return { error: `Code ${code || "?"} inconnu.` };
  await sql`INSERT INTO league_members (league_id, user_id) VALUES (${league.id}, ${userId}) ON CONFLICT DO NOTHING`;
  revalidatePath("/", "layout");
  return { ok: `Ajouté à « ${league.name} ».` };
}

