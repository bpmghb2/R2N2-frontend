// Service worker do R2DN — critérios de PWA + badge de prazos em segundo plano.
console.log('Service Worker: Script carregado');

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Pass-through (requisito de instalabilidade no Chrome).
  event.respondWith(fetch(event.request));
});

// Atualiza o badge do ícone a partir da contagem de notificações do backend.
// Os cookies httpOnly de sessão são enviados automaticamente (mesma origem).
async function atualizarBadge() {
  try {
    const res = await fetch('/api/proxy/dashboard/notificacoes', { credentials: 'include' });
    if (!res.ok) return;
    const json = await res.json();
    const count = (json && json.data && json.data.count) || 0;
    if (!self.navigator || !('setAppBadge' in self.navigator)) return;
    if (count > 0) await self.navigator.setAppBadge(count);
    else await self.navigator.clearAppBadge();
  } catch (e) {
    /* offline ou sem sessão — ignora */
  }
}

// Periodic Background Sync (Chromium; atualiza mesmo com o app fechado).
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'r2dn-badge') {
    event.waitUntil(atualizarBadge());
  }
});

// Sync único (fallback disparado pelo cliente ao fechar/ocultar).
self.addEventListener('sync', (event) => {
  if (event.tag === 'r2dn-badge') {
    event.waitUntil(atualizarBadge());
  }
});

// Permite que a página peça uma atualização imediata do badge.
self.addEventListener('message', (event) => {
  if (event.data === 'atualizar-badge') {
    event.waitUntil(atualizarBadge());
  }
});
