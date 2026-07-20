'use client';

import api from '@/lib/api';

const BASE = '/api/proxy/usuarios';

export const usuariosService = {
  listar: (filtros = {}) => api.get(BASE, { params: filtros }).then((r) => r.data),
  buscarPorId: (id) => api.get(`${BASE}/${id}`).then((r) => r.data),
  criar: (payload) => api.post(BASE, payload).then((r) => r.data),
  atualizar: (id, payload) => api.put(`${BASE}/${id}`, payload).then((r) => r.data),
  redefinirSenha: (id, payload) => api.patch(`${BASE}/${id}/senha`, payload).then((r) => r.data),
  remover: (id) => api.delete(`${BASE}/${id}`).then((r) => r.data),
};
