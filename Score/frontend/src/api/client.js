import axios from 'axios';

const api = axios.create({ baseURL: '/api', timeout: 15000 });

api.interceptors.request.use((config) => {
  const t = localStorage.getItem('sc_token');
  if (t) config.headers.Authorization = `Bearer ${t}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401 || err.response?.status === 403) {
      // Don't blow away token on 403 from a permission-style error.
      if (err.response?.status === 401) {
        localStorage.removeItem('sc_token');
        localStorage.removeItem('sc_admin');
      }
    }
    const msg = err.response?.data?.message || err.message || 'Network error';
    return Promise.reject(new Error(msg));
  }
);

export default api;
