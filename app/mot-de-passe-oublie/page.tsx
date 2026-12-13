import Link from "next/link";
import { requestReset } from "../actions";
import { ForgotForm } from "../components/forms";

export default function MotDePasseOublie() {
  return (
    <section className="card" style={{ maxWidth: 460, margin: "12px auto" }}>
      <div className="kicker">Mot de passe oublié</div>
      <h1 style={{ fontSize: "2.2rem", margin: "4px 0 12px" }}>Pas de panique</h1>
      <p className="muted" style={{ marginBottom: 14 }}>On t&apos;envoie un lien pour en choisir un nouveau.</p>
      <ForgotForm action={requestReset} />
      <p className="small" style={{ marginTop: 14 }}>
        <Link href="/connexion">← Retour à la connexion</Link>
      </p>
    </section>
  );
}
