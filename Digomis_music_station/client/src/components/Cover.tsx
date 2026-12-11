import { useState } from 'react';
import { Disc3, ListMusic, Mic2 } from 'lucide-react';
import clsx from 'clsx';
import { coverUrl } from '../lib/api';

/** Pochette d'album carrée, avec un visuel de repli si absente. */
export function Cover({
  albumId,
  hasCover = true,
  className,
  icon = 'album',
}: {
  albumId: string | null | undefined;
  hasCover?: boolean;
  className?: string;
  icon?: 'album' | 'artist' | 'playlist';
}) {
  const [failed, setFailed] = useState(false);
  const src = failed ? null : coverUrl(albumId, hasCover);
  const Icon = icon === 'artist' ? Mic2 : icon === 'playlist' ? ListMusic : Disc3;
  return (
    <div className={clsx('relative overflow-hidden bg-gradient-to-br from-zinc-800 to-zinc-900', className)}>
      {src ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-zinc-600">
          <Icon className="h-1/3 w-1/3" />
        </div>
      )}
    </div>
  );
}

/** Vignette de playlist : mosaïque de 4 pochettes (ou une seule). */
export function PlaylistCover({ albumIds, className }: { albumIds: string[]; className?: string }) {
  if (albumIds.length < 4) return <Cover albumId={albumIds[0]} hasCover={albumIds.length > 0} icon="playlist" className={className} />;
  return (
    <div className={clsx('grid grid-cols-2 overflow-hidden', className)}>
      {albumIds.slice(0, 4).map((id) => (
        <Cover key={id} albumId={id} className="aspect-square" />
      ))}
    </div>
  );
}
