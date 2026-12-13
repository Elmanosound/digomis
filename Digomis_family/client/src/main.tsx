import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Page « injoignable » quand le serveur ne répond pas (HTTPS ou localhost seulement).
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});
