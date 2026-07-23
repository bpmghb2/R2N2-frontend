'use client';

import { useEffect } from 'react';

/**
 * Registra o service worker (/sw.js) para atender aos critérios de PWA.
 *
 * O registro só ocorre em produção: em desenvolvimento o SW faz cache
 * agressivo (pass-through de fetch) e atrapalha o hot-reload do Next.js.
 */
export default function RegisterSW() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    // Em desenvolvimento, remove qualquer SW antigo (ex.: registrado numa
    // visita anterior em produção). Um SW obsoleto serve HTML em cache que
    // diverge do bundle atual — causa comum de erro de hidratação no celular.
    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker.getRegistrations?.().then((regs) => {
        regs.forEach((r) => r.unregister());
      }).catch(() => {});
      if (typeof caches !== 'undefined') {
        caches.keys?.().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
      }
      return;
    }

    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.error('Falha ao registrar o Service Worker:', err));
  }, []);

  return null;
}
