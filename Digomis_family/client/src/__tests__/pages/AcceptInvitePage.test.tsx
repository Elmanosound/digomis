import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const goToLogin = vi.hoisted(() => vi.fn());
vi.mock('../../config/api', () => ({ default: api }));
vi.mock('../../config/session', () => ({ goToLogin, SessionError: class extends Error {} }));

import { AcceptInvitePage } from '../../pages/AcceptInvitePage';
import { useAuthStore } from '../../stores/authStore';

const show = () =>
  render(
    <MemoryRouter initialEntries={['/invite/abc']}>
      <Routes>
        <Route path="/invite/:token" element={<AcceptInvitePage />} />
        <Route path="/dashboard" element={<p>Tableau</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('AcceptInvitePage', () => {
  beforeEach(() => {
    api.get.mockImplementation(async (url: string) => ({
      data: url === '/families'
        ? { families: [{ _id: 'f1', name: 'Les Martin' }] }
        : { invitation: { email: 'lea@maison.fr', role: 'member', status: 'pending', expiresAt: '', family: { id: 'f1', name: 'Les Martin', type: 'family' } } },
    }));
    api.post.mockResolvedValue({ data: {} });
  });

  it('sans session : montre le groupe et propose la connexion Digomis', async () => {
    useAuthStore.setState({ status: 'anonymous' });
    show();
    await userEvent.click(await screen.findByRole('button', { name: /compte Digomis/ }));
    expect(screen.getByRole('heading', { name: 'Les Martin' })).toBeInTheDocument();
    expect(goToLogin).toHaveBeenCalledOnce();
  });

  it('connecté : rejoint le groupe', async () => {
    useAuthStore.setState({ status: 'authenticated' });
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Rejoindre Les Martin' }));
    expect(await screen.findByText('Tableau')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/families/invitations/abc/accept');
  });
});
