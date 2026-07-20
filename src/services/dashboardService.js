'use client';

import api from '@/lib/api';

export const dashboardService = {
  resumo: () => api.get('/api/proxy/dashboard/resumo').then((r) => r.data),
  notificacoes: () => api.get('/api/proxy/dashboard/notificacoes').then((r) => r.data),
};
