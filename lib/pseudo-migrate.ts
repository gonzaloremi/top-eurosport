import type { Db } from "./db";
import { cleanPseudo, isValidPseudo } from "./pseudo";

/** Met les pseudos existants au format (minuscules, caractères autorisés), sans doublon. */
export async function migratePseudos(sql: Db) {
  const users = await sql`SELECT id, username, display_name FROM users ORDER BY id`;
  const taken = new Set<string>(users.map((u) => u.username as string));
  for (const u of users) {
    let base = cleanPseudo(u.display_name as string);
    if (!isValidPseudo(base)) base = `joueur${u.id}`;
    if (base === u.username && base === u.display_name) continue;
    taken.delete(u.username as string);
    let name = base;
    for (let i = 2; taken.has(name); i++) name = `${base.slice(0, 18)}${i}`;
    taken.add(name);
    await sql`UPDATE users SET username = ${name}, display_name = ${name} WHERE id = ${u.id}`;
  }
}
