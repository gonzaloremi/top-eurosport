"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState, ProposeResult } from "@/app/actions";
import type { Lite } from "@/lib/search";
import { cleanPseudo } from "@/lib/pseudo";
import { AthletePicker, type PickValue } from "./athlete-picker";
import { Jersey } from "./jersey";

type Action = (s: FormState, fd: FormData) => Promise<FormState>;

export function Submit({ children, className = "btn" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      {pending ? "…" : children}
    </button>
  );
}

function Feedback({ state }: { state: FormState }) {
  if (state?.error) return <p className="alert error">{state.error}</p>;
  if (state?.ok) return <p className="alert ok">{state.ok}</p>;
  return null;
}

export function AuthForm({
  action,
  mode,
  next,
  src,
  defaultName,
}: {
  action: Action;
  mode: "login" | "register";
  next: string;
  src?: string;
  defaultName?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="next" value={next} />
      {src && <input type="hidden" name="src" value={src} />}
      <label>
        {mode === "login" ? "Pseudo ou e-mail" : "Pseudo"}
        <input
          name="name"
          required
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          defaultValue={defaultName}
          onChange={(e) => {
            if (mode === "register") e.currentTarget.value = cleanPseudo(e.currentTarget.value, true);
          }}
        />
        {mode === "register" && <small className="muted">Minuscules, chiffres, _ - . · 2 à 20 caractères</small>}
      </label>
      {mode === "register" && (
        <label>
          E-mail
          <input name="email" type="email" required autoComplete="email" autoCapitalize="none" inputMode="email" />
        </label>
      )}
      <label>
        Mot de passe
        <input
          name="password"
          type="password"
          required
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
      </label>
      <Feedback state={state} />
      <Submit className="btn big">{mode === "login" ? "Se connecter" : "Créer mon compte"}</Submit>
    </form>
  );
}

export function InlineForm({
  action,
  name,
  placeholder,
  button,
  extra,
}: {
  action: Action;
  name: string;
  placeholder: string;
  button: string;
  extra?: React.InputHTMLAttributes<HTMLInputElement>;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      <div className="row">
        <input name={name} placeholder={placeholder} required {...extra} />
        <Submit>{button}</Submit>
      </div>
      <Feedback state={state} />
    </form>
  );
}

export function Top10Form({
  action,
  initial,
  catalogue: initialCatalogue,
  propose,
  disabled,
  submitLabel,
  hidden,
  autoSave,
  suggestions,
  frozen,
  banned,
  hint = true,
}: {
  action: Action;
  initial: { monde: PickValue[]; france: PickValue[] };
  catalogue: Lite[];
  propose: (fd: FormData) => Promise<ProposeResult>;
  disabled?: boolean;
  submitLabel: string;
  hidden?: Record<string, string | number>;
  /** Enregistrement automatique à chaque changement (pas de bouton). */
  autoSave?: boolean;
  /** Suggestions rapides (ids) affichées quand on touche une case vide. */
  suggestions?: Record<"monde" | "france", number[]>;
  /** Fait pulser la 1re case tant que rien n'est saisi (guidage d'accueil). */
  hint?: boolean;
  /** Cases figées (places déjà dévoilées) : non modifiables, non déplaçables. */
  frozen?: Record<"monde" | "france", boolean[]>;
  /** Athlètes déjà dévoilés : exclus de la recherche. */
  banned?: Record<"monde" | "france", number[]>;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const [values, setValues] = useState(initial);
  // Brouillon (cases 11-15) : replié par défaut, ouvert s'il contient déjà des noms
  const [draftOpen, setDraftOpen] = useState<Record<"monde" | "france", boolean>>({
    monde: initial.monde.slice(10).some((v) => v.name),
    france: initial.france.slice(10).some((v) => v.name),
  });
  const formRef = useRef<HTMLFormElement>(null);

  // ----- Enregistrement automatique -----
  const [auto, setAuto] = useState<{ status: "idle" | "saving" | "ok" | "error"; msg?: string }>({ status: "idle" });
  const firstRender = useRef(true);
  const inFlight = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  async function flush() {
    if (!formRef.current) return;
    if (inFlight.current) {
      again.current = true; // une sauvegarde est en cours : on relancera avec la dernière version
      return;
    }
    inFlight.current = true;
    setAuto({ status: "saving" });
    try {
      // les champs cachés reflètent déjà le dernier état affiché
      const res = await action(undefined, new FormData(formRef.current));
      setAuto(res?.error ? { status: "error", msg: res.error } : { status: "ok", msg: res?.ok });
    } catch {
      setAuto({ status: "error", msg: "Connexion perdue, nouvel essai au prochain changement." });
    } finally {
      inFlight.current = false;
      if (again.current) {
        again.current = false;
        flush();
      }
    }
  }
  useEffect(() => {
    if (!autoSave || disabled) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    setAuto({ status: "saving" });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      flush();
    }, 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);
  useEffect(() => {
    if (!autoSave) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (inFlight.current || timer.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [autoSave]);
  const [catalogue, setCatalogue] = useState(initialCatalogue);
  type Drag = { cat: "monde" | "france"; from: number; over: number; startY: number; dy: number; step: number; count: number; lo: number; hi: number };
  const [drag, setDrag] = useState<Drag | null>(null);
  const [settling, setSettling] = useState(false);
  const listRefs = useRef<Record<string, HTMLOListElement | null>>({});
  const scrollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastY = useRef(0);

  // Glisser-déposer : la tuile suit le doigt / la souris, les autres s'écartent, on lâche pour valider.
  useEffect(() => () => { if (scrollTimer.current) clearInterval(scrollTimer.current); }, []);

  function startDrag(e: React.PointerEvent, cat: "monde" | "france", index: number) {
    if (disabled || drag || frozen?.[cat][index]) return;
    if (scrollTimer.current) clearInterval(scrollTimer.current);
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rows = Array.from(listRefs.current[cat]?.children ?? []) as HTMLElement[];
    const step = rows.length > 1 ? rows[1].offsetTop - rows[0].offsetTop : 58;
    lastY.current = e.clientY;
    const count = draftOpen[cat] ? rows.length : Math.min(rows.length, 10);
    // les cases figées restent en place : on circule entre les autres (ex. brouillon 11 → 9 par-dessus la 10e figée)
    const fz = frozen?.[cat] ?? [];
    let lo = 0, hi = count - 1;
    while (lo < index && fz[lo]) lo++;
    while (hi > index && fz[hi]) hi--;
    setDrag({ cat, from: index, over: index, startY: e.clientY + window.scrollY, dy: 0, step, count, lo, hi });
    if (navigator.vibrate) navigator.vibrate(12);
    scrollTimer.current = setInterval(() => {
      const y = lastY.current;
      const edge = 70;
      const v = y < edge ? -12 : y > window.innerHeight - edge ? 12 : 0;
      if (v) {
        window.scrollBy(0, v);
        update(y);
      }
    }, 16);
  }
  function update(clientY: number) {
    setDrag((d) => {
      if (!d) return d;
      // la tuile reste dans la liste (entre la 1re et la 10e place)
      const dy = Math.max((d.lo - d.from) * d.step - 8, Math.min((d.hi - d.from) * d.step + 8, clientY + window.scrollY - d.startY));
      const target = Math.max(d.lo, Math.min(d.hi, d.from + Math.round(dy / d.step)));
      const over = frozen?.[d.cat][target] ? d.over : target;
      if (over !== d.over && navigator.vibrate) navigator.vibrate(6);
      return { ...d, dy, over };
    });
  }
  function moveDrag(e: React.PointerEvent) {
    if (!drag) return;
    lastY.current = e.clientY;
    update(e.clientY);
  }
  function endDrag() {
    if (scrollTimer.current) clearInterval(scrollTimer.current);
    scrollTimer.current = null;
    if (!drag) return;
    const { cat, from, over } = drag;
    setSettling(true);
    if (from !== over)
      setValues((prev) => {
        const arr = [...prev[cat]];
        // réordonne seulement les cases mobiles, les figées ne bougent pas
        const movable = arr.map((_, i) => i).filter((i) => !frozen?.[cat][i]);
        const seq = movable.map((i) => arr[i]);
        const [item] = seq.splice(movable.indexOf(from), 1);
        seq.splice(movable.indexOf(over), 0, item);
        movable.forEach((i, k) => { arr[i] = seq[k]; });
        return { ...prev, [cat]: arr };
      });
    setDrag(null);
    requestAnimationFrame(() => requestAnimationFrame(() => setSettling(false)));
  }
  function shift(cat: "monde" | "france", i: number): React.CSSProperties | undefined {
    if (!drag || drag.cat !== cat) return undefined;
    if (i === drag.from) return { transform: `translateY(${drag.dy}px)`, transition: "none", zIndex: 30 };
    const fz = frozen?.[cat] ?? [];
    if (fz[i]) return { transform: "translateY(0)" };
    // chaque case mobile glisse vers la case mobile voisine (en sautant les figées)
    if (drag.from < drag.over && i > drag.from && i <= drag.over) {
      let j = i - 1;
      while (j > drag.from && fz[j]) j--;
      return { transform: `translateY(${(j - i) * drag.step}px)` };
    }
    if (drag.from > drag.over && i >= drag.over && i < drag.from) {
      let j = i + 1;
      while (j < drag.from && fz[j]) j++;
      return { transform: `translateY(${(j - i) * drag.step}px)` };
    }
    return { transform: "translateY(0)" };
  }
  const cols = [
    { key: "monde" as const, kicker: "Maillot arc-en-ciel", title: "Top 10 Monde", theme: "theme-rainbow", jersey: "rainbow" as const },
    { key: "france" as const, kicker: "Maillot bleu", title: "Top 10 France", theme: "theme-blue", jersey: "blue" as const },
  ];
  const proposeAndRemember = async (fd: FormData) => {
    const res = await propose(fd);
    if (res.athlete) setCatalogue((c) => (c.some((a) => a.id === res.athlete!.id) ? c : [...c, res.athlete!]));
    return res;
  };
  return (
    <form
      ref={formRef}
      action={formAction}
      className={`stack ${hint && autoSave && !disabled && !values.monde.some((v) => v.name) && !values.france.some((v) => v.name) ? "hint-first" : ""}`}
      style={{ gap: 0 }}
    >
      {hidden &&
        Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="grid2">
        {cols.map((c) => {
          const filled = values[c.key].slice(0, 10).filter((v) => v.name).length;
          const taken = new Set([...values[c.key].map((v) => v.id).filter((x): x is number => !!x), ...(banned?.[c.key] ?? [])]);
          return (
            <section key={c.key} className={`game ${c.theme} open-overflow`}>
              {c.jersey === "rainbow" && <div className="rainbow-band" />}
              <div className="art">
                <div className="row" style={{ justifyContent: "space-between", marginBottom: 16 }}>
                  <div>
                    <div className="kicker">{c.kicker}</div>
                    <h2 style={{ fontSize: "2.1rem" }}>{c.title}</h2>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <Jersey variant={c.jersey} size={50} tilt={-8} />
                    <span className="counter">{filled}/10</span>
                  </div>
                </div>
                <ol
                  className={`pick-list ${drag?.cat === c.key ? "is-dragging" : ""} ${settling ? "settling" : ""}`}
                  ref={(el) => { listRefs.current[c.key] = el; }}
                >
                  {values[c.key].map((v, i) => {
                    const isFrozen = !!frozen?.[c.key][i];
                    return (
                    <li
                      className={`pick ${isFrozen ? "frozen" : ""} ${i >= 10 ? "reserve" : ""} ${i === 10 ? "reserve-first" : ""} ${i >= 10 && !draftOpen[c.key] ? "draft-hidden" : ""}`}
                      key={i}
                    >
                      <span
                        className={`medal ${i < 3 ? `m${i + 1}` : ""} ${i >= 10 ? "res" : ""} ${drag?.cat === c.key && drag.over === i ? "target" : ""}`}
                        title={i >= 10 ? "Brouillon : ne compte pas" : undefined}
                      >
                        {i + 1}
                      </span>
                      <div
                        className={`tile ${drag?.cat === c.key && drag.from === i ? "lifted" : ""}`}
                        style={shift(c.key, i)}
                      >
                        {isFrozen && !disabled && (
                          <span className="frozen-lock" title="Place déjà dévoilée par Eurosport : figée" aria-label="Figé">🔒</span>
                        )}
                        {!disabled && !isFrozen && (
                          <span
                            className="grip"
                            role="button"
                            aria-label={`Déplacer la ligne ${i + 1}`}
                            title="Maintenir et glisser pour déplacer"
                            onPointerDown={(e) => startDrag(e, c.key, i)}
                            onPointerMove={moveDrag}
                            onPointerUp={endDrag}
                            onPointerCancel={endDrag}
                          >
                            <svg viewBox="0 0 12 18" width="12" height="18" aria-hidden>
                              {[3, 9].map((x) => [3, 9, 15].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.9" />))}
                            </svg>
                          </span>
                        )}
                        <AthletePicker
                          name={`${c.key}-${i + 1}`}
                          value={v}
                          catalogue={catalogue}
                          franceOnly={c.key === "france"}
                          suggestions={suggestions?.[c.key]}
                          takenIds={v.id ? new Set([...taken].filter((x) => x !== v.id)) : taken}
                          disabled={disabled || isFrozen}
                          placeholder={isFrozen ? "Figé" : i === 0 ? "Tape un nom…" : i >= 10 ? "Brouillon" : `${i + 1}e`}
                          label={i >= 10 ? `${c.title} · brouillon (ne compte pas)` : `${c.title} · ${i + 1}${i === 0 ? "re" : "e"} place`}
                          onPropose={proposeAndRemember}
                          onChange={(nv) =>
                            setValues((prev) => {
                              const next = { ...prev, [c.key]: [...prev[c.key]] };
                              next[c.key][i] = nv;
                              return next;
                            })
                          }
                        />
                      </div>
                    </li>
                    );
                  })}
                </ol>
                {values[c.key].length > 10 && !disabled && (
                  <button
                    type="button"
                    className="draft-toggle"
                    aria-expanded={draftOpen[c.key]}
                    onClick={() => setDraftOpen((o) => ({ ...o, [c.key]: !o[c.key] }))}
                  >
                    {draftOpen[c.key] ? "▴ Replier le brouillon" : "▾ Brouillon : 5 cases pour trier"}
                    {draftOpen[c.key] && <span>ne compte pas, reste secret</span>}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {!disabled && !autoSave && (
        <div className="sticky-submit stack">
          <Feedback state={state} />
          <Submit className="btn big">{submitLabel}</Submit>
        </div>
      )}
      {!disabled && autoSave && auto.status !== "idle" && (
        <div className={`autosave ${auto.status}`} role="status" aria-live="polite">
          {auto.status === "saving" ? "Enregistrement…" : auto.status === "ok" ? `✔ ${auto.msg ?? "Enregistré"}` : `⚠️ ${auto.msg}`}
        </div>
      )}
    </form>
  );
}

export function CopyButton({ text, label, onUse, className = "btn" }: { text: string; label: string; onUse?: () => Promise<void>; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        onUse?.().catch(() => {});
        try {
          if (navigator.share && /Mobi/.test(navigator.userAgent)) {
            await navigator.share({ text });
          } else {
            await navigator.clipboard.writeText(text);
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          }
        } catch {}
      }}
    >
      {done ? "Copié ✔︎" : label}
    </button>
  );
}

export function ConfirmButton({ children, message, className = "btn link" }: { children: React.ReactNode; message: string; className?: string }) {
  return (
    <button className={className} onClick={(e) => { if (!confirm(message)) e.preventDefault(); }}>
      {children}
    </button>
  );
}

export function TokenForm({ action }: { action: (s: FormState) => Promise<FormState> }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      {state?.ok ? (
        <>
          <p className="small">
            Jeton généré (affiché une seule fois). Colle-le dans le formulaire sécurisé que Claude t&apos;ouvre,
            puis ferme cette page. L&apos;ancien jeton ne marche plus.
          </p>
          <div className="row">
            <input readOnly value={state.ok} onFocus={(e) => e.currentTarget.select()} style={{ fontFamily: "ui-monospace, monospace", fontSize: "0.85rem" }} />
            <CopyButton text={state.ok} label="Copier" />
          </div>
        </>
      ) : (
        <div>
          <Submit className="btn dark">🔑 Générer un jeton d&apos;accès</Submit>
        </div>
      )}
    </form>
  );
}

export function PseudoForm({ action, current }: { action: Action; current: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      <label>
        Pseudo
        <input
          name="name"
          defaultValue={current}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          onChange={(e) => {
            e.currentTarget.value = cleanPseudo(e.currentTarget.value, true);
          }}
        />
        <small className="muted">Minuscules, chiffres, _ - . · 2 à 20 caractères</small>
      </label>
      <Feedback state={state} />
      <div>
        <Submit>Changer mon pseudo</Submit>
      </div>
    </form>
  );
}

export function PasswordForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      <label>
        Mot de passe actuel
        <input name="current" type="password" required autoComplete="current-password" />
      </label>
      <label>
        Nouveau mot de passe
        <input name="password" type="password" required autoComplete="new-password" />
      </label>
      <Feedback state={state} />
      <div>
        <Submit className="btn ghost">Changer mon mot de passe</Submit>
      </div>
    </form>
  );
}

export function EmailForm({ action, current }: { action: Action; current: string | null }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      <label>
        E-mail
        <input name="email" type="email" required defaultValue={current ?? ""} autoComplete="email" autoCapitalize="none" inputMode="email" />
      </label>
      <Feedback state={state} />
      <div>
        <Submit>{current ? "Changer mon e-mail" : "Enregistrer mon e-mail"}</Submit>
      </div>
    </form>
  );
}

export function ForgotForm({ action }: { action: Action }) {
  const [state, formAction] = useActionState(action, undefined);
  if (state?.ok) return <p className="alert ok">{state.ok}</p>;
  return (
    <form action={formAction} className="stack">
      <label>
        E-mail du compte
        <input name="email" type="email" required autoComplete="email" autoCapitalize="none" inputMode="email" />
      </label>
      <Feedback state={state} />
      <Submit className="btn big">Recevoir un lien</Submit>
    </form>
  );
}

export function ResetForm({ action, token }: { action: Action; token: string }) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="t" value={token} />
      <label>
        Nouveau mot de passe
        <input name="password" type="password" required minLength={4} autoComplete="new-password" />
      </label>
      <Feedback state={state} />
      <Submit className="btn big">Enregistrer et me connecter</Submit>
    </form>
  );
}

/** Admin : génère un lien de réinitialisation à envoyer soi-même. */
export function AdminResetForm({ action, userId }: { action: Action; userId: number }) {
  const [state, formAction] = useActionState(action, undefined);
  if (state?.ok)
    return (
      <span className="row" style={{ gap: 6 }}>
        <CopyButton text={state.ok} label="📋 Copier le lien (1 h)" />
      </span>
    );
  return (
    <form action={formAction} style={{ display: "inline" }}>
      <input type="hidden" name="user" value={userId} />
      <Submit className="btn link">🔑 Lien mot de passe</Submit>
      {state?.error && <small className="muted"> {state.error}</small>}
    </form>
  );
}

/** Admin : ajouter un joueur à une ligue (choisie par son nom). */
export function AdminAddMemberForm({ action, userId, leagues }: { action: Action; userId: number; leagues: { code: string; name: string }[] }) {
  const [state, formAction] = useActionState(action, undefined);
  if (leagues.length === 0) return null;
  return (
    <form action={formAction} className="add-league">
      <input type="hidden" name="userId" value={userId} />
      <select name="code" required defaultValue="" aria-label="Ligue à rejoindre" className="nice-select">
        <option value="" disabled>Choisir une ligue…</option>
        {leagues.map((l) => (
          <option key={l.code} value={l.code}>{l.name}</option>
        ))}
      </select>
      <Submit className="btn">+ Ajouter</Submit>
      {state?.error && <small className="muted full">{state.error}</small>}
      {state?.ok && <small className="muted full">✔ {state.ok}</small>}
    </form>
  );
}

export function CampaignLinkForm({ action, base }: { action: Action; base: string }) {
  const [state, formAction] = useActionState(action, undefined);
  const url = state?.ok ? `${base}/l/${state.ok}` : "";
  return (
    <form action={formAction} className="stack" key={state?.ok ?? "new"}>
      <div className="add-league">
        <input name="name" required maxLength={80} placeholder="Nom de la publication" aria-label="Nom du lien" />
        <Submit className="btn">+ Créer le lien</Submit>
      </div>
      {state?.error && <p className="error">{state.error}</p>}
      {url && (
        <div className="camp-new">
          <span>✅ Lien prêt, à coller dans la publication :</span>
          <div className="row">
            <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
            <CopyButton text={url} label="Copier" />
          </div>
        </div>
      )}
    </form>
  );
}
