'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '@/services/dashboardService';

// Reflete a contagem de notificações de prazo no ícone do app instalado (Badging API).
// - Funciona em PWAs instalados no Android/desktop (Chrome/Edge) enquanto o app roda.
// - Em segundo plano, o service worker atualiza via Periodic Background Sync (best-effort).
// - iOS/Safari não suporta setAppBadge — a instalação e o modo standalone funcionam,
//   mas o número no ícone não aparece nesse SO.
export default function AppBadge() {
  const { data } = useQuery({
    queryKey: ['dashboard', 'notificacoes'],
    queryFn: () => dashboardService.notificacoes(),
    refetchInterval: 5 * 60 * 1000, // revalida a cada 5 min com o app aberto
    refetchOnWindowFocus: true,
  });

  const count = data?.data?.count ?? 0;

  // Aplica o badge no ícone.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('setAppBadge' in navigator)) return;
    if (count > 0) {
      navigator.setAppBadge(count).catch(() => {});
    } else {
      navigator.clearAppBadge?.().catch(() => {});
    }
  }, [count]);

  // Setup único: permissão de notificação + registro do periodic background sync.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Notificações ajudam o SO a exibir/atualizar o badge em segundo plano (Android).
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready
      .then(async (reg) => {
        if (!('periodicSync' in reg)) return;
        try {
          const status = await navigator.permissions?.query?.({ name: 'periodic-background-sync' });
          if (status && status.state === 'denied') return;
          await reg.periodicSync.register('r2dn-badge', { minInterval: 6 * 60 * 60 * 1000 });
        } catch {
          /* periodic sync indisponível — o badge ainda atualiza com o app aberto */
        }
      })
      .catch(() => {});

    // Ao ocultar/fechar o app, pede ao SW uma atualização do badge.
    const aoOcultar = () => {
      if (document.visibilityState !== 'hidden') return;
      navigator.serviceWorker?.ready
        .then(async (reg) => {
          try {
            if ('sync' in reg) await reg.sync.register('r2dn-badge');
          } catch {}
          reg.active?.postMessage('atualizar-badge');
        })
        .catch(() => {});
    };
    document.addEventListener('visibilitychange', aoOcultar);
    return () => document.removeEventListener('visibilitychange', aoOcultar);
  }, []);

  return null;
}
