// Écoutes à compter dans l'historique. Gardées sur l'appareil jusqu'à leur envoi :
// celles faites hors connexion partent au retour du réseau.
import { api, ApiError } from './api';

const KEY = 'digomis-music-plays';
interface Play { userId: string; trackId: string; at: string }

function read(): Play[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}
const write = (plays: Play[]) => localStorage.setItem(KEY, JSON.stringify(plays.slice(-1000)));

export function recordPlay(userId: string, trackId: string, offline: boolean) {
  write([...read(), { userId, trackId, at: new Date().toISOString() }]);
  if (!offline) void sendPlays(userId);
}

let sending = false;
export async function sendPlays(userId: string) {
  if (sending) return;
  sending = true;
  try {
    for (let p = read().find((x) => x.userId === userId); p; p = read().find((x) => x.userId === userId)) {
      const late = Date.now() - Date.parse(p.at) > 60_000;
      try {
        await api('POST', '/me/history', { trackId: p.trackId, ...(late ? { playedAt: p.at } : {}) });
      } catch (err) {
        // Pas de réseau ou serveur en panne : plus tard. Titre disparu : tant pis.
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 0 || status === 401 || status >= 500) return;
      }
      const done = p;
      write(read().filter((x) => x.at !== done.at || x.trackId !== done.trackId));
    }
  } finally {
    sending = false;
  }
}
