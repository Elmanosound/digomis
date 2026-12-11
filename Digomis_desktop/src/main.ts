// Digomis Desktop — fenêtre de bureau pour les applications Digomis du mini PC.
//
// Les serveurs (Digomis Auth, Videoclub…) tournent en permanence comme services
// systemd ; cette appli n'est qu'une fenêtre dédiée vers eux, avec une icône
// dans la barre système. Le reste de la maison peut toujours passer par un
// navigateur.

import { app, BrowserWindow, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import http from 'http';
import https from 'https';
import path from 'path';
import { appUrl, loadConfig, normalizeUrl, saveConfig, type DesktopConfig } from './config';

const ICONS = path.join(__dirname, '..', 'build', 'icons');
const ICON = path.join(ICONS, 'icon.png');
const APPS = [
  { id: 'videoclub', label: 'Videoclub', port: 4100 },
  // { id: 'cloud', label: 'Cloud', port: 4200 },
  { id: 'music', label: 'Music Station', port: 4300 },
  { id: 'cloud', label: 'Cloud', port: 4200 },
];

let config: DesktopConfig = { serverUrl: 'http://localhost:4000', closeToTray: true };
let mainWindow: BrowserWindow | null = null;
let loadingWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
// --hidden : démarrage à l'ouverture de session, directement dans la barre système.
let startHidden = process.argv.includes('--hidden');

// ── Santé du serveur ─────────────────────────────────────────

function checkHealth(base: string): Promise<boolean> {
  return new Promise((resolve) => {
    const client = base.startsWith('https') ? https : http;
    const req = client.get(`${base}/health`, { timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(base: string, attempts: number): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    if (await checkHealth(base)) return true;
    loadingWindow?.webContents.send('status', { state: 'waiting', attempt: i + 1, attempts, serverUrl: base });
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

/** Une URL est « interne » si elle vise la même machine que le portail (n'importe quel port). */
function isDigomisUrl(target: string): boolean {
  try {
    return new URL(target).hostname === new URL(config.serverUrl).hostname;
  } catch {
    return false;
  }
}

// ── Fenêtres ─────────────────────────────────────────────────

function createLoadingWindow() {
  loadingWindow = new BrowserWindow({
    width: 480,
    height: 340,
    resizable: false,
    frame: false,
    center: true,
    show: false,
    icon: ICON,
    backgroundColor: '#09090b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  loadingWindow.loadFile(path.join(__dirname, '..', 'loading.html'));
  loadingWindow.once('ready-to-show', () => {
    if (!startHidden) loadingWindow?.show();
  });
  loadingWindow.on('closed', () => {
    loadingWindow = null;
    if (!mainWindow) app.quit();
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Digomis',
    icon: ICON,
    backgroundColor: '#09090b',
    autoHideMenuBar: true,
    webPreferences: {
      // Contenu distant : aucun accès à Node, isolation complète.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Les liens vers les applis Digomis restent dans la fenêtre ; le reste
  // (TMDB, sites externes…) s'ouvre dans le navigateur par défaut.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isDigomisUrl(url)) mainWindow?.loadURL(url);
    else shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isDigomisUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Fermer = cacher dans la barre système (si activé), pour rouvrir instantanément.
  mainWindow.on('close', (event) => {
    if (!quitting && config.closeToTray && tray) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.once('ready-to-show', () => {
    if (!startHidden) mainWindow?.show();
    startHidden = false;
    loadingWindow?.destroy();
  });
  mainWindow.loadURL(config.serverUrl);
}

function show(url?: string) {
  if (!mainWindow) return;
  if (url) mainWindow.loadURL(url);
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// ── Barre système ────────────────────────────────────────────

function createTray() {
  const image = nativeImage.createFromPath(path.join(ICONS, 'tray.png'));
  tray = new Tray(image.isEmpty() ? nativeImage.createFromPath(ICON) : image);
  tray.setToolTip('Digomis');
  refreshTrayMenu();
  tray.on('click', () => show());
}

function refreshTrayMenu() {
  tray?.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Portail Digomis', click: () => show(config.serverUrl) },
      ...APPS.map((a) => ({ label: a.label, click: () => show(appUrl(config.serverUrl, a.port)) })),
      { type: 'separator' },
      { label: 'Ouvrir dans le navigateur', click: () => shell.openExternal(mainWindow?.webContents.getURL() || config.serverUrl) },
      { label: 'Changer d’adresse du serveur…', click: () => openServerSettings() },
      { type: 'separator' },
      { label: 'Quitter', click: () => { quitting = true; app.quit(); } },
    ]),
  );
}

// Menu caché (barre de menu masquée) : il apporte surtout les raccourcis clavier.
function createAppMenu() {
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'Digomis',
        submenu: [
          { label: 'Portail', accelerator: 'Ctrl+Home', click: () => show(config.serverUrl) },
          ...APPS.map((a, i) => ({ label: a.label, accelerator: `Ctrl+${i + 1}`, click: () => show(appUrl(config.serverUrl, a.port)) })),
          { type: 'separator' },
          { label: 'Quitter', accelerator: 'Ctrl+Q', click: () => { quitting = true; app.quit(); } },
        ],
      },
      {
        label: 'Affichage',
        submenu: [
          { label: 'Précédent', accelerator: 'Alt+Left', click: () => mainWindow?.webContents.navigationHistory.goBack() },
          { label: 'Suivant', accelerator: 'Alt+Right', click: () => mainWindow?.webContents.navigationHistory.goForward() },
          { role: 'reload', label: 'Recharger' },
          { role: 'togglefullscreen', label: 'Plein écran' },
          { role: 'zoomIn', label: 'Zoom avant' },
          { role: 'zoomOut', label: 'Zoom arrière' },
          { role: 'resetZoom', label: 'Taille réelle' },
          { role: 'toggleDevTools', label: 'Outils de développement' },
        ],
      },
    ]),
  );
}

// ── Démarrage / réglage de l'adresse du serveur ──────────────

async function connect() {
  const ok = await waitForServer(config.serverUrl, 20);
  if (ok) {
    if (mainWindow) {
      mainWindow.loadURL(config.serverUrl);
      show();
      loadingWindow?.destroy();
    } else {
      createMainWindow();
    }
  } else {
    loadingWindow?.webContents.send('status', { state: 'error', serverUrl: config.serverUrl });
    loadingWindow?.show();
  }
}

function openServerSettings() {
  if (!loadingWindow) createLoadingWindow();
  loadingWindow?.webContents.once('did-finish-load', () => {
    loadingWindow?.webContents.send('status', { state: 'settings', serverUrl: config.serverUrl });
  });
  loadingWindow?.show();
}

ipcMain.handle('digomis:set-server', async (_event, input: string) => {
  const url = normalizeUrl(String(input ?? ''));
  if (!url) return { ok: false, message: 'Adresse invalide' };
  config = { ...config, serverUrl: url };
  saveConfig(config);
  refreshTrayMenu();
  connect();
  return { ok: true, serverUrl: url };
});
ipcMain.handle('digomis:retry', () => connect());
ipcMain.handle('digomis:quit', () => {
  quitting = true;
  app.quit();
});

// ── Cycle de vie ─────────────────────────────────────────────

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => (mainWindow ? show() : loadingWindow?.show()));

  app.whenReady().then(() => {
    config = loadConfig();
    createAppMenu();
    try {
      createTray();
    } catch {
      tray = null; // pas de barre système : fermer quittera l'appli
    }
    createLoadingWindow();
    loadingWindow?.webContents.once('did-finish-load', () => connect());
  });

  app.on('before-quit', () => {
    quitting = true;
  });
  app.on('window-all-closed', () => {
    if (!tray) app.quit();
  });
}
