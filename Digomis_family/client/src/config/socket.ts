import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './session';

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  return socket;
}

export function connectSocket(): Socket {
  if (socket) return socket;
  // Le jeton est redemandé à chaque (re)connexion : il n'est valable que 15 minutes.
  socket = io(window.location.origin, {
    auth: (send) => {
      getAccessToken().then((token) => send({ token }), () => send({}));
    },
    transports: ['websocket', 'polling'],
    timeout: 5000,
  });
  const current = socket;
  // Connexion refusée par le serveur (jeton absent, auth en redémarrage…) :
  // socket.io ne réessaie pas tout seul dans ce cas.
  current.on('connect_error', () => {
    if (!current.active) setTimeout(() => socket === current && current.connect(), 15_000);
  });
  return current;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
