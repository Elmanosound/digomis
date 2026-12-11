import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { SessionProvider } from './lib/auth';
import { ToastProvider } from './lib/toast';
import { UploadProvider } from './lib/upload';
import { Layout } from './components/Layout';
import { FilesPage } from './pages/FilesPage';
import { SearchPage, SharesPage, TrashPage } from './pages/OtherPages';
import { PublicSharePage } from './pages/PublicSharePage';

function AppRoutes() {
  const location = useLocation();
  // Les liens de partage (/s/…) s'ouvrent sans compte Digomis.
  if (location.pathname.startsWith('/s/')) {
    return (
      <Routes>
        <Route path="/s/:token" element={<PublicSharePage />} />
      </Routes>
    );
  }
  return (
    <SessionProvider>
      <ToastProvider>
        <UploadProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Navigate to="/files/me" replace />} />
              <Route path="files/:space/*" element={<FilesPage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="trash" element={<TrashPage />} />
              <Route path="shares" element={<SharesPage />} />
              <Route path="*" element={<Navigate to="/files/me" replace />} />
            </Route>
          </Routes>
        </UploadProvider>
      </ToastProvider>
    </SessionProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
