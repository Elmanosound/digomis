import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { ROLE_LABELS, api, type Role, type User } from '../api';
import { useAuth } from '../auth';
import { TopBar } from '../components/TopBar';
import { ErrorBox } from '../components/AuthLayout';

const empty = { firstName: '', lastName: '', email: '', password: '', role: 'member' as Role };

const roleOptions = (Object.entries(ROLE_LABELS) as [Role, string][]).reverse().map(([value, label]) => <option key={value} value={value}>{label}</option>);

export function UsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState(empty);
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

  async function changeRole(u: User, role: Role) {
    if (role === 'admin' && !confirm(`Donner à ${u.firstName} tous les droits d’administration ?`)) return;
    setError(null);
    try {
      await api('PATCH', `/users/${u.id}`, { role });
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
                  {u.role !== 'member' && (
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${u.role === 'admin' ? 'bg-brand-500/15 text-brand-400' : 'bg-sky-500/15 text-sky-300'}`}>{ROLE_LABELS[u.role]}</span>
                  )}
                </p>
                <p className="truncate text-sm text-zinc-400">{u.email}</p>
              </div>
              {u.id !== me?.id && (
                <div className="flex shrink-0 items-center justify-between gap-1">
                  <select className="input w-auto py-2 text-sm" value={u.role} aria-label={`Type de compte de ${u.firstName}`} onChange={(e) => changeRole(u, e.target.value as Role)}>
                    {roleOptions}
                  </select>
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
          <select className="input" value={form.role} aria-label="Type de compte" onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>{roleOptions}</select>
          <button className="btn-primary">Créer le compte</button>
          {form.role === 'child' && (
            <p className="text-sm text-zinc-400 sm:col-span-2">
              Dans le Videoclub, un compte enfant ne voit que les films et les séries autorisés par un administrateur. Les autres applis restent complètes, comme pour un membre.
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
