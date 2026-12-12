import fs from 'fs';
import os from 'os';
import { env } from '../config/env.js';

const VIRTUAL = /^(lo|docker|br-|veth|virbr|tun|tap|wg|tailscale|zt)|vEthernet|VirtualBox|VMware/i;

/** Adresse de cette machine sur le réseau local, ou null si on ne peut pas la deviner. */
export function lanHost(): string | null {
  if (env.PUBLIC_HOST) return env.PUBLIC_HOST;
  // Dans un conteneur, on ne verrait que l'adresse interne de Docker.
  if (fs.existsSync('/.dockerenv')) return null;
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    if (VIRTUAL.test(name)) continue;
    const found = addresses?.find((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'));
    if (found) return found.address;
  }
  return null;
}
