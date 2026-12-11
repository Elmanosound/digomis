import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api';
import { safeRedirect, useAuth } from '../auth';
import { AuthLayout, ErrorBox } from '../components/AuthLayout';
import { Spinner } from '../components/Spinner';

export function RegisterPage() {
  const { user, loading, signIn, allowedRedirectOrigins, registrationOpen } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirect = safeRedirect(location.search, allowedRedirectOrigins);

  useEffect(() => {
    if (loading || !user) return;
    if (redirect) window.location.href = redirect;
    else navigate('/', { replace: true });
  }, [loading, user, redirect, navigate]);

  if (loading || user) return <Spinner fullscreen />;
  if (!registrationOpen) return <Navigate to={`/login${location.search}`} replace />;

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      signIn(await authApi.register(form));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Créer un compte" subtitle="Le premier compte créé devient administrateur du NAS.">
      <form onSubmit={onSubmit} className="space-y-4">
        <ErrorBox message={error} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="firstName">Prénom</label>
            <input id="firstName" className="input" required autoFocus value={form.firstName} onChange={set('firstName')} />
          </div>
          <div>
            <label className="label" htmlFor="lastName">Nom</label>
            <input id="lastName" className="input" value={form.lastName} onChange={set('lastName')} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" autoComplete="email" required value={form.email} onChange={set('email')} />
        </div>
        <div>
          <label className="label" htmlFor="password">Mot de passe</label>
          <input id="password" type="password" className="input" autoComplete="new-password" minLength={8} required
            value={form.password} onChange={set('password')} />
          <p className="mt-1 text-xs text-zinc-500">8 caractères minimum.</p>
        </div>
        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? 'Création…' : 'Créer mon compte'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-zinc-400">
        Déjà un compte ?{' '}
        <Link to={`/login${location.search}`} className="font-medium text-brand-400 hover:underline">Se connecter</Link>
      </p>
    </AuthLayout>
  );
}
