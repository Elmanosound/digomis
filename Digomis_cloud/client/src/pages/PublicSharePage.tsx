// Page publique d'un lien de partage : aucun compte nécessaire.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Cloud, Download } from 'lucide-react';
import type { PublicShare } from '@digomis-cloud/shared';
import { formatBytes } from '../lib/files';
import { KindIcon } from '../components/FileIcon';
import { Spinner } from '../components/Spinner';

export function PublicSharePage() {
  const { token } = useParams();
  const [share, setShare] = useState<PublicShare | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/v1/public/${token}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.message ?? 'Lien invalide');
        setShare(data);
      })
      .catch((e) => setError(e.message));
  }, [token]);

  const base = `/api/v1/public/${token}`;

  return (
    <div className="flex min-h-dvh flex-col items-center px-4 py-6 sm:py-10">
      <div className="mb-6 flex sm:mb-8 items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-500"><Cloud size={18} className="text-white" /></span>
        <span className="text-lg font-bold">Digomis Cloud</span>
      </div>
      <div className="card w-full max-w-2xl p-4 sm:p-6">
        {error ? (
          <p className="py-10 text-center text-zinc-300">{error}</p>
        ) : !share ? (
          <Spinner />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <KindIcon kind={share.kind} className="h-12 w-12 shrink-0" />
              <div className="min-w-0 flex-1">
                <h1 className="break-words text-lg sm:text-xl font-semibold">{share.name}</h1>
                <p className="text-sm text-zinc-400">
                  Partagé par {share.ownerName}
                  {!share.isDir && ` · ${formatBytes(share.size)}`}
                  {share.expiresAt && ` · jusqu’au ${new Date(share.expiresAt).toLocaleDateString('fr-FR')}`}
                </p>
              </div>
              <a href={`${base}/download`} className="btn-primary w-full shrink-0 sm:w-auto"><Download size={16} /> {share.isDir ? 'Tout (.zip)' : 'Télécharger'}</a>
            </div>

            {!share.isDir && share.kind === 'image' && <img src={`${base}/download?inline=1`} alt={share.name} className="mt-6 max-h-[60dvh] w-full rounded-lg object-contain" />}
            {!share.isDir && share.kind === 'video' && <video src={`${base}/download?inline=1`} controls playsInline className="mt-6 w-full rounded-lg" />}
            {!share.isDir && share.kind === 'audio' && <audio src={`${base}/download?inline=1`} controls className="mt-6 w-full" />}

            {share.isDir && (
              <ul className="mt-6 divide-y divide-zinc-800 rounded-lg border border-zinc-800">
                {share.entries.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">Dossier vide.</li>}
                {share.entries.map((e) => (
                  <li key={e.name} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                    <KindIcon kind={e.isDir ? 'folder' : 'other'} className="h-5 w-5 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{e.name}</span>
                    {e.isDir ? <span className="text-xs text-zinc-500">dans le .zip</span> : (
                      <a href={`${base}/file/${encodeURIComponent(e.name)}`} className="-my-2 flex items-center gap-1 whitespace-nowrap py-2 text-brand-400 hover:underline">
                        {formatBytes(e.size)} <Download size={14} />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
