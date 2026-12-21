import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { useAuthStore } from '../authStore';
import api from '@/services/api';

// Mock api
vi.mock('@/services/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

const mockedApi = api as unknown as { post: Mock; get: Mock };
const mockUser = { id: 1, username: 'test' };

describe('authStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.setState({ isAuthenticated: false, sessionChecked: false, user: null });
  });

  it('ne stocke aucun jeton dans le navigateur', async () => {
    mockedApi.post.mockResolvedValue({ data: { detail: 'ok' } });
    mockedApi.get.mockResolvedValue({ data: mockUser });

    await useAuthStore.getState().login({ username: 'test', password: 'password' });

    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('login appelle le serveur, charge le profil et marque la session active', async () => {
    mockedApi.post.mockResolvedValue({ data: { detail: 'ok' } });
    mockedApi.get.mockResolvedValue({ data: mockUser });

    await useAuthStore.getState().login({ username: 'test', password: 'password' });

    expect(mockedApi.post).toHaveBeenCalledWith('auth/token/', { username: 'test', password: 'password' });
    expect(mockedApi.get).toHaveBeenCalledWith('users/me/');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().sessionChecked).toBe(true);
    expect(useAuthStore.getState().user).toEqual(mockUser);
  });

  it('logout ferme la session localement et invalide la session côté serveur', () => {
    mockedApi.post.mockResolvedValue({ data: {} });
    useAuthStore.setState({ isAuthenticated: true, user: mockUser as never });

    useAuthStore.getState().logout();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(mockedApi.post).toHaveBeenCalledWith('auth/logout/');
  });

  it('checkAuth authentifie quand le serveur reconnaît la session (cookie)', async () => {
    mockedApi.get.mockResolvedValue({ data: mockUser });

    await useAuthStore.getState().checkAuth();

    expect(mockedApi.get).toHaveBeenCalledWith('users/me/');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user).toEqual(mockUser);
    expect(useAuthStore.getState().sessionChecked).toBe(true);
  });

  it('checkAuth ferme la session quand le serveur refuse (401)', async () => {
    useAuthStore.setState({ isAuthenticated: true, user: mockUser as never });
    mockedApi.get.mockRejectedValue({ response: { status: 401 } });

    await useAuthStore.getState().checkAuth();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().sessionChecked).toBe(true);
  });

  it('checkAuth garde la session en cas de coupure réseau', async () => {
    useAuthStore.setState({ isAuthenticated: true, user: mockUser as never });
    mockedApi.get.mockRejectedValue(new Error('Network Error'));

    await useAuthStore.getState().checkAuth();

    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().sessionChecked).toBe(true);
  });
});
