'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authService } from '@/services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(true);

  const carregarSessao = useCallback(async () => {
    try {
      const res = await authService.me();
      setUsuario(res?.data || null);
    } catch {
      setUsuario(null);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregarSessao();
  }, [carregarSessao]);

  const login = useCallback(async (email, senha, rememberMe) => {
    const res = await authService.login(email, senha, rememberMe);
    if (res?.success) {
      setUsuario(res.data.usuario);
    }
    return res;
  }, []);

  const logout = useCallback(async () => {
    await authService.logout().catch(() => {});
    setUsuario(null);
    if (typeof window !== 'undefined') window.location.href = '/auth/login';
  }, []);

  return (
    <AuthContext.Provider value={{ usuario, carregando, login, logout, recarregar: carregarSessao }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider');
  return ctx;
}
