import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { isTrustedOrigin, sameHostUrl } from './origins.js';

const app = { port: 4100, httpsPort: 8100 };

describe('sameHostUrl', () => {
  it('à la maison : port local', () => {
    expect(sameHostUrl({ protocol: 'http', hostname: '192.168.1.50' }, app)).toBe('http://192.168.1.50:4100');
  });
  it('à distance (HTTPS) : port publié par Tailscale', () => {
    expect(sameHostUrl({ protocol: 'https', hostname: 'digomis.x.ts.net' }, app)).toBe('https://digomis.x.ts.net:8100');
  });
});

describe('isTrustedOrigin', () => {
  const req = { hostname: 'digomis.x.ts.net' } as Request;
  it('accepte une autre appli de la même machine', () => {
    expect(isTrustedOrigin('https://digomis.x.ts.net:8400', req)).toBe(true);
  });
  it('refuse une autre machine du même réseau', () => {
    expect(isTrustedOrigin('https://autre.x.ts.net', req)).toBe(false);
    expect(isTrustedOrigin('https://digomis.x.ts.net.evil.com', req)).toBe(false);
  });
});
