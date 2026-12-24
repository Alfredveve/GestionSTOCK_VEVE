import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

// Les jetons JWT sont dans des cookies httpOnly : le JavaScript ne les lit jamais.
// Seul le jeton CSRF (cookie lisible) est renvoyé dans l'en-tête X-CSRFToken.
const api = axios.create({
  baseURL: '/api/v1/',
  withCredentials: true,
});

const UNSAFE_METHODS = ['post', 'put', 'patch', 'delete'];

export function getCsrfToken(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (config.method && UNSAFE_METHODS.includes(config.method.toLowerCase())) {
    const csrf = getCsrfToken();
    if (csrf) config.headers.set('X-CSRFToken', csrf);
  }
  return config;
});

// Une seule tentative de renouvellement à la fois, même si plusieurs requêtes échouent en 401.
let refreshing: Promise<unknown> | null = null;

export function refreshSession(): Promise<unknown> {
  if (!refreshing) {
    const csrf = getCsrfToken();
    refreshing = axios
      .post('/api/v1/auth/token/refresh/', {}, {
        withCredentials: true,
        headers: csrf ? { 'X-CSRFToken': csrf } : {},
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const isAuthEndpoint = originalRequest?.url?.includes('auth/') ?? false;

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      try {
        await refreshSession();
        return api(originalRequest);
      } catch {
        // Session expirée : retour à la connexion (sans boucler si on y est déjà)
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
