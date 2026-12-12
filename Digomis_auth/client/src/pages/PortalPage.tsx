import { useEffect, useState } from 'react';
import { Cloud, Film, Music, Users } from 'lucide-react';
import clsx from 'clsx';
import { api } from '../api';
import { useAuth } from '../auth';
import { TopBar } from '../components/TopBar';

interface AppInfo {
  id: string;
  name: string;
  description: string;
  url: string;
  available: boolean;
}

const ICONS: Record<string, { icon: typeof Film; color: string }> = {
  videoclub: { icon: Film, color: 'from-rose-500 to-orange-500' },
  music: { icon: Music, color: 'from-emerald-500 to-teal-500' },
  cloud: { icon: Cloud, color: 'from-sky-500 to-indigo-500' },
  family: { icon: Users, color: 'from-amber-500 to-yellow-500' },
};

export function PortalPage() {
  const { user } = useAuth();
  const [apps, setApps] = useState<AppInfo[]>([]);

  useEffect(() => {
    api<{ apps: AppInfo[] }>('GET', '/apps').then((r) => setApps(r.apps)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen">
      <TopBar />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <h1 className="text-2xl font-semibold">Bonjour {user?.firstName} 👋</h1>
        <p className="mt-1 text-zinc-400">Choisissez une application.</p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {apps.map((app) => {
            const { icon: Icon, color } = ICONS[app.id] ?? ICONS.cloud;
            const content = (
              <>
                <div className={clsx('flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br text-white', color)}>
                  <Icon size={24} />
                </div>
                <h2 className="mt-4 text-lg font-semibold">{app.name}</h2>
                <p className="mt-1 text-sm text-zinc-400">{app.description}</p>
                {!app.available && (
                  <span className="mt-3 inline-block rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-400">
                    Bientôt disponible
                  </span>
                )}
              </>
            );
            return app.available ? (
              <a key={app.id} href={app.url} className="card p-6 transition hover:-translate-y-0.5 hover:border-zinc-700">
                {content}
              </a>
            ) : (
              <div key={app.id} className="card p-6 opacity-60">{content}</div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
