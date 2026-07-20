'use client';

import axios from 'axios';

// baseURL relativo → chama as API Routes do Next (BFF), nunca o backend direto.
const api = axios.create({ baseURL: '' });

// Remove parâmetros undefined antes de enviar.
api.interceptors.request.use((config) => {
  if (config.params) {
    Object.keys(config.params).forEach((k) => {
      if (config.params[k] === undefined || config.params[k] === '') delete config.params[k];
    });
  }
  return config;
});

let refreshing = null;

// Em 401, tenta 1× o refresh; se falhar, manda para o login.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (status === 401 && original && !original._retry && !original.url?.includes('/api/auth/')) {
      original._retry = true;
      try {
        refreshing = refreshing || axios.post('/api/auth/refresh');
        await refreshing;
        refreshing = null;
        return api(original);
      } catch (e) {
        refreshing = null;
        if (typeof window !== 'undefined') {
          window.location.href = '/auth/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;
