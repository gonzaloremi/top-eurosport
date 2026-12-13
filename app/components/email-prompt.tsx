"use client";

import { useActionState, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { FormState } from "@/app/actions";
import { Submit } from "./forms";

const KEY = "top10-email-later";

/** Fenêtre « ajoute ton e-mail » pour les comptes créés avant que l'e-mail soit demandé. */
export function EmailPrompt({ action }: { action: (s: FormState, fd: FormData) => Promise<FormState> }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, undefined);
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (path.startsWith("/compte")) return;
    let later = 0;
    try {
      later = Number(localStorage.getItem(KEY) || 0);
    } catch {}
    if (Date.now() - later < 24 * 3600 * 1000) return;
    const t = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(t);
  }, [path]);

  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      router.refresh();
    }
  }, [state, router]);

  useEffect(() => {
    document.body.classList.toggle("modal-open", open);
    return () => document.body.classList.remove("modal-open");
  }, [open]);

  if (!open) return null;
  const later = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {}
    setOpen(false);
  };
  return (
    <div className="modal-backdrop">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="Ajoute ton e-mail">
        <div className="modal-kicker">Mon compte</div>
        <h3 className="modal-title">Ajoute ton e-mail</h3>
        <form action={formAction} className="stack">
          <p className="muted" style={{ margin: 0 }}>Pour récupérer ton compte si tu oublies ton mot de passe.</p>
          <input name="email" type="email" required autoComplete="email" autoCapitalize="none" inputMode="email" placeholder="toi@exemple.fr" aria-label="E-mail" />
          {state?.error && <p className="alert error">{state.error}</p>}
          <Submit className="btn big">Enregistrer</Submit>
          <button type="button" className="btn link" onClick={later}>
            Plus tard
          </button>
        </form>
      </div>
    </div>
  );
}
