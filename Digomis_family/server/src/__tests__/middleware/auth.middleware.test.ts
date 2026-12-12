import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';

const verify = vi.hoisted(() => vi.fn());
const ensure = vi.hoisted(() => vi.fn());
vi.mock('../../utils/digomis-token.js', () => ({ verifyDigomisToken: verify }));
vi.mock('../../services/profile.service.js', () => ({ ensureProfile: ensure }));

import { protect } from '../../middleware/auth.middleware.js';

async function run(authorization?: string) {
  const req = { headers: { authorization } } as Request;
  const next = vi.fn();
  await protect(req, {} as Response, next);
  return { req, error: next.mock.calls[0][0] as { statusCode?: number; message: string } | undefined };
}

describe('protect', () => {
  it('refuse sans jeton', async () => {
    expect((await run()).error?.statusCode).toBe(401);
    expect(verify).not.toHaveBeenCalled();
  });

  it('refuse un jeton invalide sans créer de profil', async () => {
    verify.mockRejectedValue(new Error('signature'));
    expect((await run('Bearer faux')).error?.statusCode).toBe(401);
    expect(ensure).not.toHaveBeenCalled();
  });

  it('accepte un jeton Digomis et attache le profil', async () => {
    verify.mockResolvedValue({ id: 'u1' });
    ensure.mockResolvedValue({ id: 'u1', email: 'a@b.c' });
    const { req, error } = await run('Bearer bon');
    expect(error).toBeUndefined();
    expect(req.user?.id).toBe('u1');
  });

  it('ne déguise pas une panne de base en 401', async () => {
    verify.mockResolvedValue({ id: 'u1' });
    ensure.mockRejectedValue(new Error('base injoignable'));
    expect((await run('Bearer bon')).error).toEqual(new Error('base injoignable'));
  });
});
