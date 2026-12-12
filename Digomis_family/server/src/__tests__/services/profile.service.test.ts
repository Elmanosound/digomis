import { beforeEach, describe, expect, it, vi } from 'vitest';

const user = vi.hoisted(() => ({ findUnique: vi.fn(), createMany: vi.fn(), update: vi.fn() }));
vi.mock('../../config/db.js', () => ({ prisma: { user } }));

import { ensureProfile } from '../../services/profile.service.js';

const identity = { id: 'u1', email: 'lea@maison.fr', firstName: 'Léa', lastName: 'Martin' };

describe('ensureProfile', () => {
  beforeEach(() => {
    user.update.mockImplementation(({ data }) => Promise.resolve({ id: 'u1', ...data }));
  });

  it('crée le profil avec l’identifiant du compte Digomis', async () => {
    user.findUnique.mockResolvedValue(null);
    await expect(ensureProfile(identity)).resolves.toMatchObject(identity);
    expect(user.createMany).toHaveBeenCalledWith({ data: [identity], skipDuplicates: true });
  });

  it('cherche par identifiant, jamais par email', async () => {
    user.findUnique.mockResolvedValue(null);
    await ensureProfile(identity);
    expect(user.findUnique).toHaveBeenCalledWith({ where: { id: 'u1' } });
  });

  it('n’écrit rien quand rien n’a changé', async () => {
    user.findUnique.mockResolvedValue({ ...identity, phone: '0600000000' });
    await expect(ensureProfile(identity)).resolves.toMatchObject({ phone: '0600000000' });
    expect(user.update).not.toHaveBeenCalled();
    expect(user.createMany).not.toHaveBeenCalled();
  });

  it('reprend un nom modifié dans le portail, sans toucher au reste', async () => {
    user.findUnique.mockResolvedValue({ ...identity, lastName: 'Ancien', phone: '06' });
    await ensureProfile(identity);
    expect(user.createMany).not.toHaveBeenCalled();
    expect(user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { email: 'lea@maison.fr', firstName: 'Léa', lastName: 'Martin' },
    });
  });
});
