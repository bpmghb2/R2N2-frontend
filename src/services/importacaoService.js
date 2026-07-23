'use client';

import api from '@/lib/api';

export const importacaoService = {
  // Envia o backup para o backend importar.
  // payload: o backup "cru", OU { backup, manterSenha } quando o operador
  // quer definir a própria senha no banco importado (mantém o acesso).
  importar: (payload) => api.post('/api/proxy/importacao', payload).then((r) => r.data),
};
