// Liste des playlists de l'utilisateur, partagée entre la barre latérale,
// le menu « Ajouter à une playlist » et les pages.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PlaylistSummary } from '@digomis-music/shared';
import { api } from './api';
import { useSession } from './auth';

interface PlaylistsApi {
  playlists: PlaylistSummary[];
  reload: () => Promise<void>;
  create: (name: string, trackIds?: string[]) => Promise<PlaylistSummary>;
  addTracks: (playlistId: string, trackIds: string[]) => Promise<void>;
}

const Ctx = createContext<PlaylistsApi | null>(null);

export function PlaylistsProvider({ children }: { children: ReactNode }) {
  const { offline } = useSession();
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);

  const reload = useCallback(async () => {
    const r = await api<{ playlists: PlaylistSummary[] }>('GET', '/me/playlists');
    setPlaylists(r.playlists);
  }, []);

  useEffect(() => {
    if (!offline) reload().catch(() => {});
  }, [reload, offline]);

  const create = useCallback(
    async (name: string, trackIds: string[] = []) => {
      const r = await api<{ playlist: PlaylistSummary }>('POST', '/me/playlists', { name, trackIds });
      await reload();
      return r.playlist;
    },
    [reload],
  );

  const addTracks = useCallback(
    async (playlistId: string, trackIds: string[]) => {
      await api('POST', `/me/playlists/${playlistId}/tracks`, { trackIds });
      await reload();
    },
    [reload],
  );

  return <Ctx.Provider value={{ playlists, reload, create, addTracks }}>{children}</Ctx.Provider>;
}

export function usePlaylists() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('usePlaylists doit être utilisé dans <PlaylistsProvider>');
  return ctx;
}
