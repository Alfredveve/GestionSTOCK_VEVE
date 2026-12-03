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
    // Reset Zustand store state
    useAuthStore.setState({ isAuthenticated: false, user: null });
  });

  it('should initialize with isAuthenticated false if no token', () => {
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('login should store tokens, load the user and set isAuthenticated to true', async () => {
    mockedApi.post.mockResolvedValue({
      data: { access: 'mock-access-token', refresh: 'mock-refresh-token' },
    });
    mockedApi.get.mockResolvedValue({ data: mockUser });

    await useAuthStore.getState().login({ username: 'test', password: 'password' });

    expect(mockedApi.post).toHaveBeenCalledWith('auth/token/', { username: 'test', password: 'password' });
    expect(mockedApi.get).toHaveBeenCalledWith('users/me/');
    expect(localStorage.getItem('access_token')).toBe('mock-access-token');
    expect(localStorage.getItem('refresh_token')).toBe('mock-refresh-token');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user).toEqual(mockUser);
  });

  it('logout should remove tokens and set isAuthenticated to false', () => {
    localStorage.setItem('access_token', 'token');
    useAuthStore.setState({ isAuthenticated: true });

    useAuthStore.getState().logout();

    expect(localStorage.getItem('access_token')).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('checkAuth should authenticate when a token exists and the user loads', async () => {
    localStorage.setItem('access_token', 'token');
    mockedApi.get.mockResolvedValue({ data: mockUser });

    await useAuthStore.getState().checkAuth();

    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user).toEqual(mockUser);
  });

  it('checkAuth should clear tokens when the user cannot be loaded', async () => {
    localStorage.setItem('access_token', 'expired');
    localStorage.setItem('refresh_token', 'expired');
    mockedApi.get.mockRejectedValue({ response: { status: 401 } });

    await useAuthStore.getState().checkAuth();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('refresh_token')).toBeNull();
  });

  it('checkAuth should keep the session on a network error', async () => {
    localStorage.setItem('access_token', 'valid');
    mockedApi.get.mockRejectedValue(new Error('Network Error'));

    await useAuthStore.getState().checkAuth();

    expect(localStorage.getItem('access_token')).toBe('valid');
  });

  it('checkAuth should stay unauthenticated without a token', async () => {
    await useAuthStore.getState().checkAuth();

    expect(mockedApi.get).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
