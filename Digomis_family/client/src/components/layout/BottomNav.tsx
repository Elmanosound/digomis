import { NavLink } from 'react-router-dom';
import { clsx } from 'clsx';
import { LayoutDashboard, Calendar, ListTodo, MessageCircle, Menu } from 'lucide-react';
import { useState } from 'react';
import { portalUrl } from '../../config/session';
import { Check, Image, LogOut, MapPin, Wallet, UtensilsCrossed, Settings, X, Package, LayoutGrid, User } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useFamilyStore } from '../../stores/familyStore';

const primaryTabs = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Accueil' },
  { to: '/calendar', icon: Calendar, label: 'Calendrier' },
  { to: '/lists', icon: ListTodo, label: 'Listes' },
  { to: '/chat', icon: MessageCircle, label: 'Chat' },
];

const moreTabs = [
  { to: '/inventory', icon: Package, label: 'Inventaire' },
  { to: '/media', icon: Image, label: 'Photos' },
  { to: '/location', icon: MapPin, label: 'Carte' },
  { to: '/budget', icon: Wallet, label: 'Budget' },
  { to: '/meals', icon: UtensilsCrossed, label: 'Repas' },
  { to: '/family/settings', icon: Settings, label: 'Paramètres' },
  { to: '/profile', icon: User, label: 'Profil' },
];

export function BottomNav() {
  const [showMore, setShowMore] = useState(false);
  const logout = useAuthStore((s) => s.logout);
  const { families, activeFamily, switchFamily } = useFamilyStore();

  return (
    <>
      {/* More menu overlay */}
      {showMore && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowMore(false)} />
          <div className="absolute bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 max-h-[75dvh] overflow-y-auto bg-white dark:bg-gray-800 rounded-t-2xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold">Plus</h3>
              <button onClick={() => setShowMore(false)} className="-m-2 p-3" aria-label="Fermer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {/* Changement de groupe : dans la barre latérale sur grand écran */}
            {families.length > 1 && (
              <div className="mb-3 border-b border-gray-200 dark:border-gray-700 pb-3">
                {families.map((f) => (
                  <button
                    key={f._id}
                    onClick={() => { switchFamily(f._id); setShowMore(false); }}
                    className={clsx('flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-sm', f._id === activeFamily?._id && 'font-semibold text-primary-600')}
                  >
                    <Check className={clsx('w-4 h-4 shrink-0', f._id !== activeFamily?._id && 'invisible')} />
                    <span className="truncate">{f.name}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-4 gap-1">
              {moreTabs.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setShowMore(false)}
                  className="flex flex-col items-center gap-1 px-1 py-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700"
                >
                  <Icon className="w-6 h-6 text-gray-600 dark:text-gray-400" />
                  <span className="text-xs text-gray-600 dark:text-gray-400">{label}</span>
                </NavLink>
              ))}
              <a
                href={portalUrl()}
                className="flex flex-col items-center gap-1 px-1 py-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <LayoutGrid className="w-6 h-6 text-gray-600 dark:text-gray-400" />
                <span className="text-xs text-gray-600 dark:text-gray-400">Portail</span>
              </a>
              <button
                onClick={() => logout()}
                className="flex flex-col items-center gap-1 px-1 py-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <LogOut className="w-6 h-6 text-gray-600 dark:text-gray-400" />
                <span className="text-xs text-gray-600 dark:text-gray-400">Déconnexion</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 lg:hidden bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 safe-area-bottom">
        <div className="flex items-center justify-around h-16">
          {primaryTabs.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                clsx(
                  'flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5',
                  isActive ? 'text-primary-600' : 'text-gray-500'
                )
              }
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium">{label}</span>
            </NavLink>
          ))}
          <button
            onClick={() => setShowMore(!showMore)}
            className={clsx('flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-0.5', showMore ? 'text-primary-600' : 'text-gray-500')}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] font-medium">Plus</span>
          </button>
        </div>
      </nav>
    </>
  );
}
