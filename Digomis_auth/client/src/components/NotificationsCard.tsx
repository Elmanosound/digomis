import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, BellRing, Send } from 'lucide-react';
import { api } from '../api';
import { ErrorBox } from './AuthLayout';
import { currentSubscription, disablePush, enablePush, pushUnavailable } from '../push';

interface Settings {
  devices: number;
  topics: { id: string; app: string; label: string; enabled: boolean }[];
}

const APP_NAMES: Record<string, string> = { videoclub: 'Videoclub', family: 'Family' };

/** Notifications : activer sur cet appareil, et choisir lesquelles (pour tous ses appareils). */
export function NotificationsCard() {
  const unavailable = pushUnavailable();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [here, setHere] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = () => api<Settings>('GET', '/notifications/settings').then(setSettings);
  useEffect(() => {
    load().catch((e) => setError(e.message));
    currentSubscription().then((s) => setHere(Boolean(s)), () => setHere(false));
  }, []);

  async function run(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await work();
      if (done) setInfo(done);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setHere(Boolean(await currentSubscription().catch(() => null)));
      load().catch(() => {});
    }
  }

  async function toggleTopic(id: string, enabled: boolean) {
    setSettings((s) => s && { ...s, topics: s.topics.map((t) => (t.id === id ? { ...t, enabled } : t)) });
    await api('PUT', '/notifications/settings', { topic: id, enabled }).catch((e) => {
      setError(e.message);
      load();
    });
  }

  const apps = [...new Set(settings?.topics.map((t) => t.app))];

  return (
    <section className="card mt-4 space-y-4 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-semibold"><Bell size={18} /> Notifications</h2>
      <ErrorBox message={error} />
      {info && <p className="text-sm text-emerald-400">{info}</p>}

      {unavailable ? (
        <p className="text-sm text-zinc-400">{unavailable}</p>
      ) : here === null ? null : here ? (
        <div className="flex flex-wrap gap-2">
          <p className="flex w-full items-center gap-2 text-sm text-emerald-400"><BellRing size={16} /> Activées sur cet appareil.</p>
          <button className="btn-ghost text-sm" disabled={busy} onClick={() => run(() => api('POST', '/notifications/test'), 'Notification d’essai envoyée.')}>
            <Send size={16} /> Envoyer un essai
          </button>
          <button className="btn-ghost text-sm" disabled={busy} onClick={() => run(disablePush)}>
            <BellOff size={16} /> Désactiver ici
          </button>
        </div>
      ) : (
        <div>
          <p className="text-sm text-zinc-400">Nouvel épisode, message de la famille… recevez-les même quand l’appli est fermée.</p>
          <button className="btn-primary mt-3 w-full sm:w-auto" disabled={busy} onClick={() => run(enablePush)}>
            <BellRing size={16} /> Activer sur cet appareil
          </button>
        </div>
      )}
      {settings && settings.devices > 0 && (
        <p className="text-xs text-zinc-500">{settings.devices} appareil{settings.devices > 1 ? 's' : ''} reçoi{settings.devices > 1 ? 'vent' : 't'} vos notifications.</p>
      )}

      {settings && settings.topics.length > 0 && (
        <div className="space-y-4 border-t border-zinc-800 pt-4">
          <p className="text-sm text-zinc-400">À recevoir, sur tous vos appareils :</p>
          {apps.map((app) => (
            <fieldset key={app}>
              <legend className="mb-1 text-xs font-semibold uppercase tracking-wider text-zinc-500">{APP_NAMES[app] ?? app}</legend>
              {settings.topics.filter((t) => t.app === app).map((t) => (
                <label key={t.id} className="flex cursor-pointer items-start gap-3 py-2 text-sm">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-500" checked={t.enabled} onChange={(e) => toggleTopic(t.id, e.target.checked)} />
                  {t.label}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      )}
    </section>
  );
}

/** Sur le portail : rappel discret tant que cet appareil ne reçoit rien. */
export function NotificationsHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (pushUnavailable() || Notification.permission === 'denied') return;
    currentSubscription().then((s) => setShow(!s), () => {});
  }, []);
  if (!show) return null;
  return (
    <Link to="/account" className="card mt-6 flex items-center gap-3 p-4 text-sm hover:border-zinc-700">
      <BellRing size={20} className="shrink-0 text-brand-400" />
      <span className="flex-1">Recevoir les nouveaux épisodes et les messages de la famille sur cet appareil</span>
    </Link>
  );
}
