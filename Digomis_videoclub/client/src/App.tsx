import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from './lib/auth';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { MovieDetailPage } from './pages/MovieDetailPage';
import { SeriesDetailPage } from './pages/SeriesDetailPage';
import { PlayerPage } from './pages/PlayerPage';
import { SearchPage } from './pages/SearchPage';
import { LibrariesPage } from './pages/LibrariesPage';
import { CollectionPage, CollectionsPage } from './pages/CollectionPages';
import { UnsortedPage } from './pages/UnsortedPage';
import { DuplicatesPage } from './pages/DuplicatesPage';
import { ListPage } from './pages/ListPage';
import { IgnoredPage } from './pages/IgnoredPage';

function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useSession();
  return isAdmin ? <>{children}</> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/watch/:kind/:id" element={<PlayerPage />} />
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="movies" element={<CatalogPage key="movies" type="movies" />} />
            <Route path="movies/:id" element={<MovieDetailPage />} />
            <Route path="series" element={<CatalogPage key="series" type="series" />} />
            <Route path="series/:id" element={<SeriesDetailPage />} />
            <Route path="collections" element={<CollectionsPage />} />
            <Route path="collections/:id" element={<CollectionPage />} />
            <Route path="list" element={<ListPage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="admin/libraries" element={<AdminOnly><LibrariesPage /></AdminOnly>} />
            <Route path="admin/unsorted" element={<AdminOnly><UnsortedPage /></AdminOnly>} />
            <Route path="admin/ignored" element={<AdminOnly><IgnoredPage /></AdminOnly>} />
            <Route path="admin/duplicates" element={<AdminOnly><DuplicatesPage /></AdminOnly>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  );
}
