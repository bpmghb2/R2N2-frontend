'use client';

import React, { Suspense, useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '@/context/AuthContext';

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#152238]" />}>
      <Login />
    </Suspense>
  );
}

function Login() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Load saved e-mail on mount (senha nunca é persistida — segurança).
  useEffect(() => {
    const savedEmail = localStorage.getItem('remembered_email');
    const isRemembered = localStorage.getItem('remember_me') === 'true';
    if (isRemembered && savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
    }
  }, []);

  // Lock body scroll and prevent pull-to-refresh / scrolling / zooming during login
  useEffect(() => {
    document.body.classList.add('overflow-hidden', 'fixed', 'inset-0', 'w-full', 'max-w-full');
    const preventDefault = (e) => e.preventDefault();
    document.addEventListener('touchmove', preventDefault, { passive: false });
    return () => {
      document.body.classList.remove('overflow-hidden', 'fixed', 'inset-0', 'w-full', 'max-w-full');
      document.removeEventListener('touchmove', preventDefault);
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPassword = password.trim();
      const res = await login(cleanEmail, cleanPassword, rememberMe);
      if (!res?.success) {
        throw new Error(res?.message || 'Credenciais inválidas');
      }
      if (rememberMe) {
        localStorage.setItem('remembered_email', email);
        localStorage.setItem('remember_me', 'true');
      } else {
        localStorage.removeItem('remembered_email');
        localStorage.removeItem('remember_me');
      }
      // Perfil "cliente" acessa apenas o Painel de Pendências (lista de cards).
      const perfil = res?.data?.usuario?.perfil;
      const destino =
        perfil === 'cliente' ? '/pendencias' : searchParams.get('redirect') || '/dashboard';
      router.replace(destino);
    } catch (err) {
      setError(
        err?.response?.data?.message || 'Credenciais inválidas. Verifique o usuário e a senha.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#152238] flex flex-col items-center justify-center p-4 font-sans text-slate-800">
      <div className="w-full max-w-md flex flex-col items-center">
        {/* Logo outside the card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          className="w-full flex justify-center items-center px-4 mb-6 sm:mb-8"
        >
          <img
            src="/logo1.png"
            alt="RN Gerenciadora"
            className="w-full max-h-20 object-contain"
            referrerPolicy="no-referrer"
          />
        </motion.div>

        {/* Card containing the login form */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="w-full bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-100"
        >
          <div className="p-6 sm:p-8">
            <div className="text-center mb-6 border-b border-slate-100 pb-4">
              <h2 className="text-slate-600 text-xs font-bold uppercase tracking-widest font-mono">
                Controle de Acesso
              </h2>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              {error && (
                <div className="bg-rose-50 text-rose-600 p-3 rounded-lg text-xs font-medium border border-rose-100 text-center">
                  {error}
                </div>
              )}

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider ml-1">
                  Usuário
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white transition-all text-slate-800"
                    placeholder="ex: email@provedor.com.br"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider ml-1">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white transition-all text-slate-800"
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pl-1 py-1">
                <label className="flex items-center gap-3 cursor-pointer select-none text-xs text-slate-600 font-medium hover:text-slate-900 transition-colors">
                  <div className="relative flex items-center justify-center">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="sr-only"
                    />
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all ${
                        rememberMe
                          ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                          : 'bg-white border-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {rememberMe && (
                        <svg
                          className="w-3.5 h-3.5 stroke-current stroke-[3.5] text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                  </div>
                  <span>Lembrar meu acesso</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 rounded-xl transition-colors mt-2 text-sm uppercase tracking-widest disabled:opacity-70 flex items-center justify-center"
              >
                {loading ? 'Autenticando...' : 'Entrar no Sistema'}
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
