import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import { AppRouter } from './router';
import { useAuthStore } from './stores/authStore';
import { useUIStore } from './stores/uiStore';

export default function App() {
  const init = useAuthStore((s) => s.init);
  const { theme } = useUIStore();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    // Barre d'état du téléphone de la couleur de l'en-tête.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1f2937' : '#ffffff');
  }, [theme]);

  useEffect(() => {
    init();
  }, [init]);

  return (
    <>
      <AppRouter />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            borderRadius: '12px',
            fontSize: '14px',
          },
        }}
      />
    </>
  );
}
