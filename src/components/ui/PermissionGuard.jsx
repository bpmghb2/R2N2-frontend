'use client';

import { usePermissions } from '@/context/PermissionContext';

// Renderiza os filhos só se o usuário tiver a permissão. Apenas UX — backend revalida.
export default function PermissionGuard({ permission, fallback = null, children }) {
  const { hasPermission } = usePermissions();
  if (permission && !hasPermission(permission)) return fallback;
  return children;
}
