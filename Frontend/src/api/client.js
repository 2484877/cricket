import axios from 'axios';

/**
 * Single axios instance. Base URL is /api so the Vite dev proxy
 * (vite.config.js) forwards to Spring Boot at :8080. In production
 * point your reverse proxy / CDN at the same /api prefix.
 */
const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

// Attach JWT on every request if present in localStorage.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('fc_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Global response interceptor for clean error messages and auto-logout on 401.
api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      // Token rejected -> clear local state. The router will redirect to /login.
      localStorage.removeItem('fc_token');
      localStorage.removeItem('fc_user');
    }
    const msg =
      err.response?.data?.message ||
      err.response?.data?.error ||
      err.message ||
      'Network error';
    return Promise.reject(new Error(msg));
  }
);

export default api;
