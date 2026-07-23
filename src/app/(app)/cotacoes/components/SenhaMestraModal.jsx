'use client';

import { useState } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Lock } from 'lucide-react';
import { authService } from '@/services/authService';

// Modal de confirmação por Senha Mestra para mudanças sensíveis de status.
export default function SenhaMestraModal({ titulo = 'Confirmação necessária', descricao, onConfirmar, onFechar }) {
  const [senha, setSenha] = useState('');
  const [verificando, setVerificando] = useState(false);

  const confirmar = async (e) => {
    e?.preventDefault();
    if (!senha.trim()) return;
    setVerificando(true);
    try {
      const res = await authService.verificarSenhaMestra(senha.trim());
      if (res?.data?.ok) {
        onConfirmar();
      } else {
        toast.error('Senha mestra incorreta.');
      }
    } catch {
      toast.error('Não foi possível validar a senha.');
    } finally {
      setVerificando(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="no-print fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs font-sans text-left text-xs"
    >
      <motion.div
        initial={{ scale: 0.95, y: 15 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 15 }}
        className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col p-6"
      >
        <h3 className="font-display font-medium text-lg tracking-wider uppercase mb-2">{titulo}</h3>
        <p className="text-slate-500 mb-4">{descricao || 'Informe a senha mestra para confirmar esta alteração.'}</p>

        <form onSubmit={confirmar} className="space-y-2">
          <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Senha Mestra</label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoFocus
              placeholder="••••••"
              className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white transition-all text-slate-800"
            />
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <button type="button" onClick={onFechar} className="px-4 py-2 text-slate-500 hover:text-slate-800 cursor-pointer">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={verificando || !senha.trim()}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50"
            >
              {verificando ? 'Verificando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
