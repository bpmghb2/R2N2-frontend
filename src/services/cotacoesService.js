'use client';

import api from '@/lib/api';

const BASE = '/api/proxy/cotacoes';

export const cotacoesService = {
  listar: (filtros = {}) => api.get(BASE, { params: filtros }).then((r) => r.data),
  buscarPorId: (id) => api.get(`${BASE}/${id}`).then((r) => r.data),
  criar: (payload) => api.post(BASE, payload).then((r) => r.data),
  atualizar: (id, payload) => api.put(`${BASE}/${id}`, payload).then((r) => r.data),
  alterarStatus: (id, payload) => api.patch(`${BASE}/${id}/status`, payload).then((r) => r.data),
  aprovar: (id, payload) => api.post(`${BASE}/${id}/aprovar`, payload).then((r) => r.data),
  clonar: (id) => api.post(`${BASE}/${id}/clonar`).then((r) => r.data),
  remover: (id) => api.delete(`${BASE}/${id}`).then((r) => r.data),
};
