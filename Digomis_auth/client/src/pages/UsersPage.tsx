import { useEffect, useState, type FormEvent } from 'react';
import { Shield, Trash2, UserPlus } from 'lucide-react';
import { api, type User } from '../api';
import { useAuth } from '../auth';
import { TopBar } from '../components/TopBar';
import { ErrorBox } from '../components/AuthLayout';

const empty = { firstName: '', lastName: '', email: '', password: '', role: 'member' as const };

export function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState<{ firstName: string; lastName: string; email: string; password: string; role: 'admin' | 'member' }>(empty);
  const [error, setError] = useState<string | null>(null);

  const load = () => api<{ users: User[] }>('GET', '/users').then((r) => setUsers(r.users));
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api('POST', '/users', form);
      setForm(empty);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function toggleRole(u: User) {
    setError(null);
    try {
      await api('PATCH', `/users/${u.id}`, { role: u.role === 'admin' ? 'member' : 'admin' });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(u: User) {
    if (!confirm(`Supprimer le compte de ${u.firstName} (${u.email}) ?`)) return;
    setError(null);
    try {
      await api('DELETE', `/users/${u.id}`);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="min-h-dvh">
      <TopBar />
      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-10">
        <h1 className="text-2xl font-semibold">Comptes Digomis</h1>
        <p className="mt-1 text-zinc-400">Ces comptes donnent accès à toutes les applications du NAS.</p>

        <div className="mt-6"><ErrorBox message={error} /></div>

        <ul className="card mt-4 divide-y divide-zinc-800">
          {users.map((u) => (
            <li key={u.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {u.firstName} {u.lastName}
                  {u.role === 'admin' && (
                    <span className="ml-2 rounded-full bg-brand-500/15 px-2 py-0.5 text-xs text-brand-400">admin</span>
                  )}
                </p>
                <p className="truncate text-sm text-zinc-400">{u.email}</p>
              </div>
              {u.id !== me?.id && (
                <div className="-ml-3 flex shrink-0 justify-between gap-1 sm:ml-0">
                  <button className="btn-ghost text-sm" onClick={() => toggleRole(u)} title="Changer le rôle">
                    <Shield size={16} /> {u.role === 'admin' ? 'Retirer admin' : 'Passer admin'}
                  </button>
                  <button className="btn-danger" onClick={() => remove(u)} title="Supprimer" aria-label={`Supprimer ${u.firstName}`}>
                    <Trash2 size={16} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        <form onSubmit={onCreate} className="card mt-6 grid gap-4 p-4 sm:p-6 sm:grid-cols-2">
          <h2 className="flex items-center gap-2 font-semibold sm:col-span-2"><UserPlus size={18} /> Ajouter un compte</h2>
          <input className="input" placeholder="Prénom" required value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          <input className="input" placeholder="Nom" value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          <input className="input" type="email" placeholder="Email" required value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="input" type="password" placeholder="Mot de passe (8+ caractères)" minLength={8} required
            autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as 'admin' | 'member' })}>
            <option value="member">Membre</option>
            <option value="admin">Administrateur</option>
          </select>
          <button className="btn-primary">Créer le compte</button>
        </form>
      </main>
    </div>
  );
}
