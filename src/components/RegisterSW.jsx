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
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;

    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.error('Falha ao registrar o Service Worker:', err));
  }, []);

  return null;
}
