import { create } from 'zustand';
import type { UpdateProfileData, User } from '@digomis-family/shared';
import api from '../config/api';
import { endSession, goToLogin, refreshSession, SessionError } from '../config/session';
import { connectSocket, disconnectSocket } from '../config/socket';

interface AuthState {
  user: User | null;
  /** loading : vérification de la session Digomis en cours. */
  status: 'loading' | 'authenticated' | 'anonymous' | 'error';
  error: string | null;
  init: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: UpdateProfileData) => Promise<void>;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  status: 'loading',
  error: null,

  init: async () => {
    set({ status: 'loading', error: null });
    try {
      await refreshSession();
      const { data } = await api.get('/auth/me');
      connectSocket();
      set({ user: data.user, status: 'authenticated' });
    } catch (err) {
      if (err instanceof SessionError && err.loggedOut) return set({ user: null, status: 'anonymous' });
      set({
        status: 'error',
        error: err instanceof SessionError ? err.message : 'Le serveur de Digomis Family a répondu par une erreur.',
      });
    }
  },

  logout: async () => {
    disconnectSocket();
    await endSession().catch(() => {});
    goToLogin();
  },

  updateProfile: async (profileData) => {
    const { data } = await api.patch('/auth/profile', profileData);
    set({ user: data.user });
  },
}));
