// Notifications de cet appareil : abonnement auprès du navigateur, puis du serveur.
import { api } from './api';

const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Pourquoi cet appareil ne peut pas recevoir de notifications (null : il peut). */
export function pushUnavailable(): string | null {
  if (!window.isSecureContext) return 'Ouvrez le portail par son adresse en « https://…ts.net » (accès à distance) : les notifications ne marchent pas avec l’adresse de la maison.';
  if (ios && !installed) return 'Sur iPhone et iPad, ajoutez d’abord le portail à l’écran d’accueil (Safari → Partager → Sur l’écran d’accueil), puis ouvrez-le depuis cette icône.';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'Ce navigateur ne sait pas recevoir de notifications.';
  if (!import.meta.env.PROD) return 'Indisponible en développement (pas de service worker).';
  return null;
}

const registration = () => navigator.serviceWorker.ready;

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushUnavailable()) return null;
  return (await registration()).pushManager.getSubscription();
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** À appeler depuis un clic : iPhone refuse sinon de demander l'autorisation. */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(permission === 'denied'
      ? 'Les notifications sont bloquées pour Digomis : autorisez-les dans les réglages du téléphone (ou du navigateur), puis réessayez.'
      : 'Autorisation non donnée.');
  }
  const { publicKey } = await api<{ publicKey: string }>('GET', '/notifications/key');
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  // Clé du serveur changée (réinstallation) : l'ancien abonnement ne marche plus.
  const key = sub?.options.applicationServerKey;
  if (sub && key && btoa(String.fromCharCode(...new Uint8Array(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== publicKey) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToBytes(publicKey) });
  await api('POST', '/notifications/subscribe', sub.toJSON());
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await api('POST', '/notifications/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
