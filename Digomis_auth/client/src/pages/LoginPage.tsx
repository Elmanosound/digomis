import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../api';
import { safeRedirect, useAuth } from '../auth';
import { AuthLayout, ErrorBox } from '../components/AuthLayout';
import { Spinner } from '../components/Spinner';

export function LoginPage() {
  const { user, loading, signIn, allowedRedirectOrigins, registrationOpen } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const redirect = safeRedirect(location.search, allowedRedirectOrigins);

  // Déjà connecté : on renvoie directement vers l'appli demandée (ou le portail).
  useEffect(() => {
    if (loading || !user) return;
    if (redirect) window.location.href = redirect;
    else navigate('/', { replace: true });
  }, [loading, user, redirect, navigate]);

  if (loading || user) return <Spinner fullscreen />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      signIn(await authApi.login(email, password));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout title="Connexion" subtitle="Un seul compte pour toutes vos applis Digomis.">
      <form onSubmit={onSubmit} className="space-y-4">
        <ErrorBox message={error} />
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" type="email" className="input" autoComplete="email" required autoFocus
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">Mot de passe</label>
          <input id="password" type="password" className="input" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button type="submit" className="btn-primary w-full" disabled={submitting}>
          {submitting ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
      {registrationOpen && (
        <p className="mt-6 text-center text-sm text-zinc-400">
          Pas encore de compte ?{' '}
          <Link to={`/register${location.search}`} className="font-medium text-brand-400 hover:underline">
            Créer un compte
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}
