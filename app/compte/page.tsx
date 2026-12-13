import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { changeEmail, changePassword, changePseudo, logout } from "../actions";
import { EmailForm, PasswordForm, PseudoForm } from "../components/forms";
import { InstallButton } from "../components/install-prompt";

export default async function Compte() {
  const user = await requireUser();
  return (
    <>
      <div className="section-title" style={{ marginTop: 6 }}>
        <div>
          <div className="kicker">Mon compte</div>
          <h1>Paramètres</h1>
        </div>
      </div>

      {user.is_admin && (
        <Link href="/admin" className="card admin-entry">
          <span>
            <strong>Espace admin</strong>
            <span className="muted small"> · résultats, revue, catalogue, joueurs</span>
          </span>
          <span aria-hidden>→</span>
        </Link>
      )}

      <InstallButton />

      <section className="card">
        <h2 style={{ marginBottom: 12 }}>Pseudo</h2>
        <PseudoForm action={changePseudo} current={user.display_name} />
      </section>

      <section className="card" id="email">
        <h2 style={{ marginBottom: 12 }}>E-mail</h2>
        <EmailForm action={changeEmail} current={user.email} />
      </section>

      <section className="card">
        <h2 style={{ marginBottom: 12 }}>Mot de passe</h2>
        <PasswordForm action={changePassword} />
      </section>

      <form action={logout} style={{ textAlign: "center" }}>
        <button className="btn link">Se déconnecter</button>
      </form>
    </>
  );
}
