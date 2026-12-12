import { NavLink } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import clsx from 'clsx';

export interface Tab { to: string; label: string; icon: LucideIcon; end?: boolean }

const item = 'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition active:scale-95';

/** Barre d'onglets du bas, sur téléphone (la navigation habituelle prend le relais dès 768 px). */
export function BottomNav({ tabs, more, className }: { tabs: Tab[]; more?: { label: string; icon: LucideIcon; open: boolean; onClick: () => void }; className?: string }) {
  return (
    <nav aria-label="Navigation" className={clsx('border-t border-zinc-800/80 bg-zinc-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden', className)}>
      <div className="flex h-14">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => clsx(item, isActive ? 'text-brand-400' : 'text-zinc-400')}>
            <Icon size={22} /> <span className="max-w-full truncate px-0.5">{label}</span>
          </NavLink>
        ))}
        {more && (
          <button onClick={more.onClick} aria-expanded={more.open} className={clsx(item, more.open ? 'text-brand-400' : 'text-zinc-400')}>
            <more.icon size={22} /> <span>{more.label}</span>
          </button>
        )}
      </div>
    </nav>
  );
}
