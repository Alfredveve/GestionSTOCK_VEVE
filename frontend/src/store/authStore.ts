import { create } from 'zustand';
import api from '@/services/api';
import type { AuthUser } from '@/types';

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface RegisterData {
  username: string;
  email: string;
  password: string;
}

interface AuthState {
  isAuthenticated: boolean;
  // false tant que la session n'a pas été vérifiée auprès du serveur au démarrage
  sessionChecked: boolean;
  user: AuthUser | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  resetPassword: (identifier: string) => Promise<void>;
  confirmResetPassword: (uid: string, token: string, newPassword: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
}

// Aucun jeton n'est stocké côté navigateur : le serveur pose des cookies httpOnly.
export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: false,
  sessionChecked: false,
  user: null,
  login: async (credentials) => {
    await api.post('auth/token/', credentials);
    const userResponse = await api.get('users/me/');
    set({ isAuthenticated: true, sessionChecked: true, user: userResponse.data });
  },
  register: async (data) => {
    await api.post('auth/users/', data);
  },
  resetPassword: async (identifier) => {
    await api.post('auth/users/reset_password/', { identifier });
  },
  confirmResetPassword: async (uid, token, newPassword) => {
    await api.post('auth/users/reset_password_confirm/', { uid, token, new_password: newPassword });
  },
  logout: () => {
    set({ isAuthenticated: false, user: null });
    // Invalide la session côté serveur ; l'échec éventuel ne doit pas bloquer la déconnexion locale
    api.post('auth/logout/').catch(() => undefined);
  },
  checkAuth: async () => {
    try {
      const userResponse = await api.get('users/me/');
      set({ isAuthenticated: true, user: userResponse.data });
    } catch (error) {
      // Seul un refus d'authentification ferme la session ; une coupure réseau la laisse en l'état
      if ((error as { response?: { status?: number } })?.response?.status === 401) {
        set({ isAuthenticated: false, user: null });
      }
    } finally {
      set({ sessionChecked: true });
    }
  },
}));
