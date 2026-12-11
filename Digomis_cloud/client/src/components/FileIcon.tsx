import { useState } from 'react';
import { Archive, File, FileText, FileType2, Film, Folder, Image, Music } from 'lucide-react';
import clsx from 'clsx';
import type { EntryKind, SpaceId } from '@digomis-cloud/shared';
import { hasThumb, thumbUrl } from '../lib/files';

const ICONS: Record<EntryKind, { icon: typeof File; color: string }> = {
  folder: { icon: Folder, color: 'text-sky-400' },
  image: { icon: Image, color: 'text-pink-400' },
  video: { icon: Film, color: 'text-rose-400' },
  audio: { icon: Music, color: 'text-emerald-400' },
  pdf: { icon: FileType2, color: 'text-red-400' },
  text: { icon: FileText, color: 'text-zinc-300' },
  archive: { icon: Archive, color: 'text-amber-400' },
  document: { icon: FileText, color: 'text-blue-400' },
  other: { icon: File, color: 'text-zinc-400' },
};

export function KindIcon({ kind, className }: { kind: EntryKind; className?: string }) {
  const { icon: Icon, color } = ICONS[kind];
  return <Icon className={clsx(color, className)} fill={kind === 'folder' ? 'currentColor' : 'none'} fillOpacity={kind === 'folder' ? 0.2 : 0} />;
}

/** Miniature pour les images, sinon icône du type. */
export function FileThumb({ space, path, name, kind, className, iconClassName }: {
  space: SpaceId; path: string; name: string; kind: EntryKind; className?: string; iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (hasThumb(name, kind) && !failed) {
    return <img src={thumbUrl(space, path)} alt="" loading="lazy" onError={() => setFailed(true)} className={clsx('object-cover', className)} />;
  }
  return (
    <div className={clsx('flex items-center justify-center', className)}>
      <KindIcon kind={kind} className={iconClassName ?? 'h-1/2 w-1/2'} />
    </div>
  );
}
