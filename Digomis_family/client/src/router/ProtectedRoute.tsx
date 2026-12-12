import { useEffect } from 'react';
import { Button } from '../components/ui/Button';
import { Spinner } from '../components/ui/Spinner';
import { goToLogin } from '../config/session';
import { useAuthStore } from '../stores/authStore';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { status, error } = useAuthStore();

  useEffect(() => {
    if (status === 'anonymous') goToLogin();
  }, [status]);

  if (status === 'authenticated') return <>{children}</>;

  return (
    <div className="min-h-screen flex items-center justify-center p-6 text-center text-gray-900 dark:text-white">
      {status === 'error' ? (
        <div>
          <p className="text-lg font-semibold">Impossible d'ouvrir Digomis Family</p>
          <p className="mt-2 text-sm text-gray-500">{error}</p>
          <Button className="mt-6" onClick={() => window.location.reload()}>Réessayer</Button>
        </div>
      ) : (
        <Spinner />
      )}
    </div>
  );
}
