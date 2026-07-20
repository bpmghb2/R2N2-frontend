'use client';

import { createContext, useContext, useMemo } from 'react';
import { useAuth } from './AuthContext';

const PermissionContext = createContext(null);

const PERFIS_ESCRITA = ['administrador', 'ti', 'gestor', 'padrao'];
const ACOES_ESCRITA = ['criar', 'editar', 'aprovar', 'deletar'];

// Espelho da regra do backend (verificarPermissao). Apenas UX — o backend valida de novo.
export function avaliarPermissao(usuario, chave) {
  if (!usuario) return false;
  const [modulo, acao] = String(chave).split(':');
  const perfil = usuario.perfil;

  // 1. administrador / ti → total.
  if (perfil === 'administrador' || perfil === 'ti') return true;

  // 2. flags de área.
  if (modulo === 'configuracoes' && !usuario.acesso_configuracoes) return false;
  if (modulo === 'controles' && !usuario.acesso_controles) return false;

  // 3. visualizar → qualquer autenticado (respeitadas as flags acima).
  if (acao === 'visualizar') return true;

  // 4. escrita → perfis autorizados.
  if (ACOES_ESCRITA.includes(acao)) return PERFIS_ESCRITA.includes(perfil);

  return false;
}

export function PermissionProvider({ children }) {
  const { usuario } = useAuth();

  const value = useMemo(
    () => ({
      hasPermission: (chave) => avaliarPermissao(usuario, chave),
      perfil: usuario?.perfil,
      podeConfiguracoes:
        !!usuario &&
        (usuario.perfil === 'administrador' || usuario.perfil === 'ti' || usuario.acesso_configuracoes),
      podeControles:
        !!usuario &&
        (usuario.perfil === 'administrador' || usuario.perfil === 'ti' || usuario.acesso_controles),
    }),
    [usuario]
  );

  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
}

export function usePermissions() {
  const ctx = useContext(PermissionContext);
  if (!ctx) throw new Error('usePermissions deve ser usado dentro de PermissionProvider');
  return ctx;
}
