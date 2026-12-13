import { NextResponse, type NextRequest } from "next/server";
import { createSession } from "@/lib/auth";
import { ensureSchema, sql } from "@/lib/db";
import { hashToken } from "@/lib/email";

/** Arrivée dans Chrome/Safari depuis Messenger : on reconnecte le joueur puis on propose l'installation. */
export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get("t") ?? "";
  const u = req.nextUrl.searchParams.get("u") ?? "";
  await ensureSchema();
  const [row] = t
    ? await sql<{ user_id: number }[]>`
        UPDATE login_handoffs SET used_at = now()
        WHERE token_hash = ${hashToken(t)} AND used_at IS NULL AND expires_at > now()
        RETURNING user_id`
    : [];
  if (row) {
    await createSession(row.user_id);
    return NextResponse.redirect(new URL("/pronos?installer=1", req.url));
  }
  // Lien expiré : on retombe sur la connexion (pseudo prérempli), l'installation sera proposée.
  const back = new URL("/connexion", req.url);
  back.searchParams.set("next", "/pronos?installer=1");
  back.searchParams.set("installer", "1");
  if (u) back.searchParams.set("u", u);
  return NextResponse.redirect(back);
}
