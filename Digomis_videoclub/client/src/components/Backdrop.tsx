import { imageUrl } from '../lib/api';

/** Image de fond plein cadre avec dégradés, pour les pages de fiche et l'accueil. */
export function Backdrop({ path, tall }: { path: string | null; tall?: boolean }) {
  const src = imageUrl(path, 'w1280');
  return (
    <div className={`absolute inset-x-0 top-0 -z-10 overflow-hidden ${tall ? 'h-[85vh]' : 'h-[70vh]'}`}>
      {src ? (
        <img src={src} alt="" className="h-full w-full object-cover object-top opacity-60" />
      ) : (
        <div className="h-full w-full bg-gradient-to-br from-brand-600/20 via-zinc-950 to-zinc-950" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-zinc-950/90 via-zinc-950/30 to-transparent" />
    </div>
  );
}
