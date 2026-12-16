import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getUser } from "@/lib/auth";
import { SRC_COOKIE, VISITOR_COOKIE, cleanSource, isBotOrPrefetch } from "@/lib/campaign";
import { ensureSchema, sql } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Lien de campagne : compte le clic puis envoie sur la création de compte (ou les pronos si déjà connecté). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const slug = cleanSource((await params).slug);
  await ensureSchema();
  const [link] = slug ? await sql<{ id: number }[]>`SELECT id FROM campaign_links WHERE slug = ${slug}` : [];
  const user = await getUser();

  const dest = user
    ? new URL("/pronos", req.url)
    : new URL(`/connexion?${new URLSearchParams({ mode: "inscription", next: "/pronos?bienvenue=tous", ...(link ? { src: slug } : {}) })}`, req.url);
  const res = NextResponse.redirect(dest, 302);
  res.headers.set("Cache-Control", "no-store");
  if (!link || isBotOrPrefetch(req.headers)) return res;

  let visitor = req.cookies.get(VISITOR_COOKIE)?.value ?? "";
  if (!/^[a-f0-9]{16,40}$/.test(visitor)) {
    visitor = randomBytes(12).toString("hex");
    res.cookies.set(VISITOR_COOKIE, visitor, { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 400, httpOnly: true });
  }
  const known = !!user || req.cookies.has("top10_known");
  await sql`INSERT INTO link_clicks (link_id, visitor, known, user_id) VALUES (${link.id}, ${visitor}, ${known}, ${user?.id ?? null})`;
  if (!user) res.cookies.set(SRC_COOKIE, slug, { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, httpOnly: true });
  return res;
}
