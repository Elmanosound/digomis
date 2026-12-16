// E-mails d'invitation, envoyés depuis la boîte configurée (MAIL_* : Gmail ou autre SMTP).
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export const mailEnabled = () => Boolean(env.MAIL_USER && env.MAIL_PASSWORD);

let transport: nodemailer.Transporter | null = null;
function getTransport() {
  transport ??= nodemailer.createTransport({
    host: env.MAIL_HOST,
    port: env.MAIL_PORT,
    secure: env.MAIL_PORT === 465,
    // Gmail affiche le mot de passe d'application en 4 groupes : les espaces ne comptent pas.
    auth: { user: env.MAIL_USER, pass: env.MAIL_PASSWORD.replace(/\s+/g, '') },
    connectionTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transport;
}

/** Au démarrage : dit tout de suite dans le journal si l'adresse ou le mot de passe sont faux. */
export async function checkMail(): Promise<void> {
  if (!mailEnabled()) {
    logger.info('E-mails désactivés (MAIL_USER / MAIL_PASSWORD vides) : les invitations se partagent par lien');
    return;
  }
  try {
    await getTransport().verify();
    logger.info({ from: env.MAIL_USER, host: env.MAIL_HOST }, 'E-mails d’invitation prêts');
  } catch (err) {
    logger.error({ err: (err as Error).message, host: env.MAIL_HOST }, 'Connexion à la boîte e-mail impossible : vérifiez MAIL_USER et MAIL_PASSWORD');
  }
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const dateFr = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

export interface InvitationMail {
  to: string;
  inviter: string;
  family: string;
  link: string;
  expiresAt: Date;
}

/** Lien par Tailscale : l'appli Tailscale doit être active pour l'ouvrir. */
const remote = (link: string) => /^https:\/\/[^/]+\.ts\.net[:/]/.test(link);

export function invitationMessage(m: InvitationMail) {
  const subject = `${m.inviter} vous invite à rejoindre « ${m.family} »`;
  const text = [
    'Bonjour,',
    '',
    `${m.inviter} vous invite à rejoindre « ${m.family} » sur Digomis Family : l’agenda, les listes, les messages et le budget de la famille.`,
    '',
    `Pour accepter, ouvrez ce lien (valable jusqu’au ${dateFr(m.expiresAt)}) :`,
    m.link,
    '',
    `Il faut un compte Digomis à cette adresse e-mail. Si vous n’en avez pas encore, demandez-le à ${m.inviter}.`,
    ...(remote(m.link) ? ['', 'Le lien s’ouvre avec Tailscale activé sur votre téléphone ou ordinateur, connecté au réseau de la famille.'] : []),
  ].join('\n');
  const html = `<!doctype html>
<html lang="fr"><body style="margin:0;padding:24px;background:#f3f4f6;font-family:system-ui,-apple-system,'Segoe UI',sans-serif;color:#111827">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:16px;padding:28px">
    <p style="margin:0 0 16px;font-size:18px;font-weight:600">${escape(subject)}</p>
    <p style="margin:0 0 20px;line-height:1.5">Digomis Family réunit l’agenda, les listes, les messages et le budget de la famille.</p>
    <p style="margin:0 0 24px"><a href="${escape(m.link)}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">Rejoindre « ${escape(m.family)} »</a></p>
    <p style="margin:0 0 8px;font-size:13px;color:#4b5563">Lien valable jusqu’au ${escape(dateFr(m.expiresAt))}. S’il ne s’ouvre pas, copiez cette adresse :</p>
    <p style="margin:0 0 20px;font-size:13px;word-break:break-all"><a href="${escape(m.link)}" style="color:#2563eb">${escape(m.link)}</a></p>
    <p style="margin:0;font-size:13px;color:#4b5563">Il faut un compte Digomis à cette adresse e-mail. Si vous n’en avez pas encore, demandez-le à ${escape(m.inviter)}.</p>${remote(m.link) ? `
    <p style="margin:12px 0 0;font-size:13px;color:#4b5563">Le lien s’ouvre avec Tailscale activé sur votre téléphone ou ordinateur, connecté au réseau de la famille.</p>` : ''}
  </div>
</body></html>`;
  return { subject, text, html };
}

/** Envoie l'invitation ; renvoie une raison lisible en cas d'échec. */
export async function sendInvitation(m: InvitationMail): Promise<{ sent: true } | { sent: false; reason: string }> {
  if (!mailEnabled()) return { sent: false, reason: 'L’envoi d’e-mails n’est pas configuré' };
  try {
    await getTransport().sendMail({
      from: { name: env.MAIL_FROM_NAME, address: env.MAIL_USER },
      to: m.to,
      ...invitationMessage(m),
    });
    logger.info({ to: m.to.replace(/^(.).*@/, '$1…@') }, 'Invitation envoyée par e-mail');
    return { sent: true };
  } catch (err) {
    logger.error({ err: (err as Error).message }, 'Invitation non envoyée par e-mail');
    return { sent: false, reason: 'L’e-mail n’a pas pu partir (voir le journal de Family)' };
  }
}
