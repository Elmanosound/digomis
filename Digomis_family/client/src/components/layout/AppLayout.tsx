import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { Header } from './Header';
import { ChatBot } from '../chat/ChatBot';
import { PageSpinner } from '../ui/Spinner';
import { useSocketNotifications } from '../../hooks/useSocketNotifications';
import { useFamilyStore } from '../../stores/familyStore';

export function AppLayout() {
  useSocketNotifications();

  // La connexion Digomis ramène à n'importe quelle page : les groupes doivent
  // être chargés avant de l'afficher, pas seulement par le tableau de bord.
  const fetchFamilies = useFamilyStore((s) => s.fetchFamilies);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    fetchFamilies().catch(() => {}).finally(() => setReady(true));
  }, [fetchFamilies]);

  return (
    <div className="min-h-dvh bg-gray-50 dark:bg-gray-900">
      <Sidebar />
      <div className="lg:ml-64">
        <Header />
        <main className="p-4 lg:p-6 pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-6">
          {ready ? <Outlet /> : <PageSpinner />}
        </main>
      </div>
      <BottomNav />
      {/* AI chatbot — floating button above the bottom nav */}
      <ChatBot />
    </div>
  );
}
