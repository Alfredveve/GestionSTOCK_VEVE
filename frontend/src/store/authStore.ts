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
  user: AuthUser | null;
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  resetPassword: (identifier: string) => Promise<void>;
  confirmResetPassword: (uid: string, token: string, newPassword: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAuthenticated: !!localStorage.getItem('access_token'),
  user: null,
  login: async (credentials) => {
    const response = await api.post('auth/token/', credentials);
    const { access, refresh } = response.data;
    localStorage.setItem('access_token', access);
    localStorage.setItem('refresh_token', refresh);
    
    // Fetch user details immediately after login
    const userResponse = await api.get('users/me/');
    set({ isAuthenticated: true, user: userResponse.data });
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
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    set({ isAuthenticated: false, user: null });
  },
  checkAuth: async () => {
    const token = localStorage.getItem('access_token');
    if (token) {
        try {
            const userResponse = await api.get('users/me/');
            set({ isAuthenticated: true, user: userResponse.data });
        } catch (error) {
            // Seul un refus d'authentification invalide la session ; une coupure réseau ne déconnecte pas
            if ((error as { response?: { status?: number } })?.response?.status === 401) {
              localStorage.removeItem('access_token');
              localStorage.removeItem('refresh_token');
              set({ isAuthenticated: false, user: null });
            }
        }
    } else {
        set({ isAuthenticated: false, user: null });
    }
  }
}));
