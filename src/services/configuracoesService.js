'use client';

import api from '@/lib/api';

const BASE = '/api/proxy/configuracoes';

export const configuracoesService = {
  obter: () => api.get(BASE).then((r) => r.data),
  atualizar: (payload) => api.put(BASE, payload).then((r) => r.data),
  obterApiKey: () => api.get(`${BASE}/api-key`).then((r) => r.data),
  gerarApiKey: () => api.post(`${BASE}/api-key`).then((r) => r.data),
  definirSenhaMestra: (senha) => api.post(`${BASE}/senha-mestra`, { senha }).then((r) => r.data),
};
