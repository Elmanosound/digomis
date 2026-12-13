import { ChevronDown, Smartphone } from 'lucide-react';

const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const phone = window.matchMedia('(hover: none)').matches;

/** Sur téléphone, dans le navigateur : comment mettre Digomis sur l'écran d'accueil. */
export function InstallHint() {
  if (!phone || standalone) return null;
  return (
    <details className="card group mt-6 text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden">
        <Smartphone size={20} className="shrink-0 text-brand-400" />
        <span className="flex-1">Mettre Digomis sur l’écran d’accueil</span>
        <ChevronDown size={18} className="shrink-0 text-zinc-500 transition group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4 text-zinc-300">
        <p><strong className="text-white">iPhone, iPad</strong> : dans Safari, bouton Partager, puis « Sur l’écran d’accueil ».</p>
        <p><strong className="text-white">Android</strong> : dans Chrome, menu ⋮, puis « Ajouter à l’écran d’accueil » ou « Installer l’application ».</p>
        <p className="text-zinc-400">Faites de même dans chaque appli (Videoclub, Music…) pour lui donner sa propre icône et l’ouvrir en plein écran.</p>
        {!window.isSecureContext && (
          <p className="text-amber-200">Utilisez l’adresse en « https://…ts.net » : avec celle-ci, Android ne crée qu’un simple raccourci vers le navigateur.</p>
        )}
      </div>
    </details>
  );
}
