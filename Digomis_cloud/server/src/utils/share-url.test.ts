import { afterEach, describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { env } from '../config/env.js';
import { browserAuthUrl } from './auth-url.js';
import { shareUrl } from './share-url.js';

const from = (protocol: string, host: string) => ({ protocol, hostname: host.split(':')[0], get: () => host }) as unknown as Request;
const initial = { ...env };
afterEach(() => Object.assign(env, initial));

describe('shareUrl', () => {
  it('garde l’adresse utilisée par le navigateur', () => {
    expect(shareUrl(from('http', '192.168.1.50:4200'), 'abc')).toBe('http://192.168.1.50:4200/s/abc');
    expect(shareUrl(from('https', 'digomis.x.ts.net:8200'), 'abc')).toBe('https://digomis.x.ts.net:8200/s/abc');
  });
  it('remplace localhost par l’adresse du réseau', () => {
    env.PUBLIC_HOST = '192.168.1.50';
    expect(shareUrl(from('http', 'localhost:4200'), 'abc')).toBe('http://192.168.1.50:4200/s/abc');
  });
  it('utilise l’adresse Internet quand les liens sont publics', () => {
    env.PUBLIC_SHARE_URL = 'https://digomis.x.ts.net:8443';
    expect(shareUrl(from('http', 'localhost:4200'), 'abc')).toBe('https://digomis.x.ts.net:8443/s/abc');
  });
});

describe('browserAuthUrl', () => {
  it('port 4000 à la maison, adresse du portail sans port en HTTPS', () => {
    Object.assign(env, { AUTH_URL: '', AUTH_PORT: 4000, AUTH_HTTPS_PORT: 443 });
    expect(browserAuthUrl(from('http', 'localhost:4200'))).toBe('http://localhost:4000');
    expect(browserAuthUrl(from('https', 'digomis.x.ts.net:8200'))).toBe('https://digomis.x.ts.net');
  });
});
