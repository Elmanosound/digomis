import { useState, type FormEvent } from 'react';
import { ROLE_LABELS, api } from '../api';
import { useAuth } from '../auth';
import { TopBar } from '../components/TopBar';
import { ErrorBox } from '../components/AuthLayout';
import { NotificationsCard } from '../components/NotificationsCard';

export function AccountPage() {
  const { user } = useAuth();
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);
    try {
      await api('PATCH', '/auth/me/password', { currentPassword, newPassword });
      setDone(true);
      setCurrent('');
      setNew('');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto max-w-lg px-4 py-6 sm:py-10">
        <h1 className="text-2xl font-semibold">Mon compte</h1>
        <div className="card mt-6 p-5 sm:p-6">
          <p className="font-medium">{user?.firstName} {user?.lastName}</p>
          <p className="break-words text-sm text-zinc-400">{user?.email} · {user && ROLE_LABELS[user.role]}</p>
        </div>
        <NotificationsCard />
        <form onSubmit={onSubmit} className="card mt-4 space-y-4 p-5 sm:p-6">
          <h2 className="font-semibold">Changer de mot de passe</h2>
          <ErrorBox message={error} />
          {done && <p className="text-sm text-emerald-400">Mot de passe mis à jour.</p>}
          <div>
            <label className="label" htmlFor="cur">Mot de passe actuel</label>
            <input id="cur" type="password" className="input" required autoComplete="current-password"
              value={currentPassword} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="new">Nouveau mot de passe</label>
            <input id="new" type="password" className="input" required minLength={8} autoComplete="new-password"
              value={newPassword} onChange={(e) => setNew(e.target.value)} />
          </div>
          <button className="btn-primary w-full sm:w-auto">Enregistrer</button>
        </form>
      </main>
    </div>
  );
}
