// Pont minimal entre la fenêtre de chargement (fichier local) et le processus principal.
// La fenêtre principale (contenu distant) n'a PAS de preload.
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('digomis', {
  onStatus: (cb: (status: unknown) => void) => ipcRenderer.on('status', (_e, status) => cb(status)),
  setServer: (url: string) => ipcRenderer.invoke('digomis:set-server', url),
  retry: () => ipcRenderer.invoke('digomis:retry'),
  quit: () => ipcRenderer.invoke('digomis:quit'),
});
