import { beforeEach, describe, expect, it, vi } from 'vitest';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const token = (secondsLeft: number) => `x.${btoa(JSON.stringify({ exp: Date.now() / 1000 + secondsLeft }))}.y`;

const config = { authUrl: 'http://nas:4000', authLoginUrl: 'http://nas:4000/login', portalUrl: 'http://nas:4000', lanHost: '192.168.1.50' };
const fetchMock = vi.fn();

describe('session Digomis', () => {
  let session: typeof import('../../config/session');

  beforeEach(async () => {
    vi.resetModules();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    session = await import('../../config/session');
  });

  const respond = (refresh: () => Response | Promise<Response>) =>
    fetchMock.mockImplementation(async (url: string) => (url === '/api/v1/config' ? json(config) : refresh()));
  const refreshCalls = () => fetchMock.mock.calls.filter(([url]) => url === 'http://nas:4000/api/v1/auth/refresh');

  it('demande un seul jeton pour plusieurs requêtes simultanées, puis le garde', async () => {
    respond(() => json({ accessToken: token(900) }));
    await Promise.all([session.getAccessToken(), session.getAccessToken(), session.getAccessToken()]);
    await session.getAccessToken();
    expect(refreshCalls()).toHaveLength(1);
    expect(refreshCalls()[0][1]).toMatchObject({ method: 'POST', credentials: 'include' });
  });

  it('renouvelle un jeton sur le point d’expirer', async () => {
    respond(() => json({ accessToken: token(10) }));
    await session.getAccessToken();
    await session.getAccessToken();
    expect(refreshCalls()).toHaveLength(2);
  });

  it('distingue « pas connecté » de « serveur en panne »', async () => {
    respond(() => json({}, 401));
    await expect(session.refreshSession()).rejects.toMatchObject({ loggedOut: true });
    respond(() => json({}, 500));
    await expect(session.refreshSession()).rejects.toMatchObject({ loggedOut: false });
    respond(() => Promise.reject(new TypeError('réseau')));
    await expect(session.refreshSession()).rejects.toMatchObject({ loggedOut: false });
  });

  it('remplace localhost par l’adresse du réseau dans les liens à envoyer', async () => {
    respond(() => json({}));
    await session.loadConfig();
    expect(session.shareableOrigin()).toBe('http://192.168.1.50:3000');
  });
});
