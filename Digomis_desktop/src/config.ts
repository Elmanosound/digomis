import { app } from 'electron';
import fs from 'fs';
import path from 'path';

// Réglages de l'appli de bureau, dans ~/.config/Digomis/config.json.
// Sur le mini PC, l'adresse par défaut (localhost) convient ; sur un autre PC
// de la maison, on y met l'adresse du mini PC (ex. http://192.168.1.50:4000),
// et sur un portable qui sort, son adresse Tailscale (ex. digomis.xxxx.ts.net).

export interface DesktopConfig {
  /** Adresse du portail Digomis (Digomis Auth). */
  serverUrl: string;
  /** Fermer la fenêtre la cache dans la barre système au lieu de quitter. */
  closeToTray: boolean;
}

const DEFAULTS: DesktopConfig = {
  serverUrl: 'http://localhost:4000',
  closeToTray: true,
};

const file = () => path.join(app.getPath('userData'), 'config.json');

export function loadConfig(): DesktopConfig {
  let saved: Partial<DesktopConfig> = {};
  try {
    saved = JSON.parse(fs.readFileSync(file(), 'utf8'));
  } catch {
    /* premier lancement */
  }
  const config = { ...DEFAULTS, ...saved };
  // Variable d'environnement prioritaire (pratique pour tester).
  if (process.env.DIGOMIS_URL) config.serverUrl = process.env.DIGOMIS_URL;
  config.serverUrl = normalizeUrl(config.serverUrl) ?? DEFAULTS.serverUrl;
  return config;
}

export function saveConfig(config: DesktopConfig) {
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(config, null, 2));
}

/**
 * "192.168.1.50" → "http://192.168.1.50:4000"
 * "digomis.xxxx.ts.net" → "https://digomis.xxxx.ts.net" (accès à distance)
 * null si l'adresse est invalide.
 */
export function normalizeUrl(input: string): string | null {
  let value = input.trim();
  if (!value) return null;
  if (!/^https?:\/\//i.test(value)) value = `${/^[^/:]+\.ts\.net\/?$/i.test(value) ? 'https' : 'http'}://${value}`;
  try {
    const url = new URL(value);
    if (!url.port && url.protocol === 'http:') url.port = '4000';
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Adresse d'une autre appli Digomis de la même machine (même hôte, autre port).
 * En HTTPS (accès à distance), le port est décalé de 4000 : 4100 → 8100.
 */
export function appUrl(serverUrl: string, port: number): string {
  const url = new URL(serverUrl);
  url.port = String(url.protocol === 'https:' ? port + 4000 : port);
  return url.origin;
}
