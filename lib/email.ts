import "server-only";
import { createHash, randomBytes } from "node:crypto";

export function cleanEmail(raw: string) {
  return raw.trim().toLowerCase();
}

export function isValidEmail(e: string) {
  return e.length <= 120 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(e);
}

/** Jeton de réinitialisation : on n'enregistre que son empreinte. */
export function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}
export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export const mailConfigured = () => !!process.env.SMTP_URL;

/**
 * Envoi d'e-mail par SMTP (SMTP_URL, ex. smtps://compte:motdepasse-app@smtp.gmail.com:465 ; MAIL_FROM optionnel).
 * Renvoie false si l'envoi n'est pas configuré ou a échoué.
 */
export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  const url = process.env.SMTP_URL;
  if (!url) return false;
  try {
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport(url);
    const from = process.env.MAIL_FROM || `Top10 <${decodeURIComponent(new URL(url).username)}>`;
    await transport.sendMail({ from, to, subject, text });
    return true;
  } catch (e) {
    console.error("sendMail", (e as Error).message);
    return false;
  }
}
