import { describe, expect, it } from 'vitest';
import { env } from '../config/env.js';
import { appUrl, wants } from './push.js';

// Sans les adresses forcées d'un .env de développement.
for (const app of Object.values(env.APPS)) app.url = '';

describe('appUrl', () => {
  it('garde le nom du portail et prend le port de l’appli', () => {
    expect(appUrl('https://digomis.tailnet.ts.net', 'family', '/chat')).toBe('https://digomis.tailnet.ts.net:8400/chat');
    expect(appUrl('http://localhost:4000', 'videoclub', '/series/1')).toBe('http://localhost:4100/series/1');
    expect(appUrl('https://digomis.tailnet.ts.net', null, '/account')).toBe('https://digomis.tailnet.ts.net/account');
  });
});

describe('wants', () => {
  it('suit le choix de l’utilisateur, sinon le réglage par défaut', () => {
    expect(wants(null, 'family.messages')).toBe(true);
    expect(wants(null, 'videoclub.movies')).toBe(false);
    expect(wants({ 'family.messages': false }, 'family.messages')).toBe(false);
  });
});
