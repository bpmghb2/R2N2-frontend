'use client';

import api from '@/lib/api';

export const authService = {
  login: (email, senha, rememberMe) =>
    api.post('/api/auth/login', { email, senha, rememberMe }).then((r) => r.data),
  logout: () => api.post('/api/auth/logout').then((r) => r.data),
  me: () => api.get('/api/auth/me').then((r) => r.data),
  trocarSenha: (senhaAtual, novaSenha) =>
    api.post('/api/proxy/auth/trocar-senha', { senhaAtual, novaSenha }).then((r) => r.data),
  verificarSenhaMestra: (senha) =>
    api.post('/api/proxy/auth/verificar-senha-mestra', { senha }).then((r) => r.data),
};
