"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** « i » qui ouvre une fenêtre d'explication centrée (fond assombri, bouton Fermer). */
export function InfoTip({
  children,
  label = "Explication",
  title,
  kicker,
}: {
  children: React.ReactNode;
  label?: string;
  title?: string;
  kicker?: string;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.classList.add("modal-open");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("modal-open");
    };
  }, [open]);

  return (
    <span className="info-tip">
      <button type="button" className="info-btn" aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        i
      </button>
      {open &&
        mounted &&
        createPortal(
          <div className="modal-backdrop" onClick={() => setOpen(false)}>
            <div className="modal-card" role="dialog" aria-modal="true" aria-label={title ?? label} onClick={(e) => e.stopPropagation()}>
              {kicker && <div className="modal-kicker">{kicker}</div>}
              {title && <h3 className="modal-title">{title}</h3>}
              <div className="modal-body">{children}</div>
              <button type="button" className="modal-close" onClick={() => setOpen(false)} autoFocus>
                Fermer
              </button>
            </div>
          </div>,
          document.body
        )}
    </span>
  );
}
