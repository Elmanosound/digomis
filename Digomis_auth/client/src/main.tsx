import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Page « injoignable » et notifications (HTTPS ou localhost seulement).
if (import.meta.env.PROD) navigator.serviceWorker?.register('/sw.js').catch(() => {});
