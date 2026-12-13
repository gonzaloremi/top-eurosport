import Link from "next/link";
import { resetPassword } from "../actions";
import { ResetForm } from "../components/forms";

export default async function Reinitialiser({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t } = await searchParams;
  const token = typeof t === "string" ? t.slice(0, 100) : "";
  return (
    <section className="card" style={{ maxWidth: 460, margin: "12px auto" }}>
      <div className="kicker">Mot de passe</div>
      <h1 style={{ fontSize: "2.2rem", margin: "4px 0 12px" }}>Nouveau mot de passe</h1>
      {token ? (
        <ResetForm action={resetPassword} token={token} />
      ) : (
        <p className="alert error">
          Lien incomplet. <Link href="/mot-de-passe-oublie">Refais une demande</Link>.
        </p>
      )}
    </section>
  );
}
