'use client';

import api from '@/lib/api';

export const importacaoService = {
  // Envia o JSON completo do backup para o backend importar.
  importar: (backup) => api.post('/api/proxy/importacao', backup).then((r) => r.data),
};
