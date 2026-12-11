import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from './lib/auth';
import { PlayerProvider } from './lib/player';
import { PlaylistsProvider } from './lib/playlists';
import { ToastProvider } from './lib/toast';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { AlbumsPage, ArtistsPage, TracksPage } from './pages/BrowsePages';
import { AlbumPage, ArtistPage } from './pages/DetailPages';
import { FavoritesPage, HistoryPage, PlaylistPage, SearchPage } from './pages/PersonalPages';
import { LibrariesPage } from './pages/LibrariesPage';

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useSession();
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <SessionProvider>
      <ToastProvider>
        <PlaylistsProvider>
          <PlayerProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<HomePage />} />
                  <Route path="search" element={<SearchPage />} />
                  <Route path="albums" element={<AlbumsPage />} />
                  <Route path="albums/:id" element={<AlbumPage />} />
                  <Route path="artists" element={<ArtistsPage />} />
                  <Route path="artists/:id" element={<ArtistPage />} />
                  <Route path="tracks" element={<TracksPage />} />
                  <Route path="favorites" element={<FavoritesPage />} />
                  <Route path="history" element={<HistoryPage />} />
                  <Route path="playlists/:id" element={<PlaylistPage />} />
                  <Route path="admin/libraries" element={<AdminOnly><LibrariesPage /></AdminOnly>} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </PlayerProvider>
        </PlaylistsProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
