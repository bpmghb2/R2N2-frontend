'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Lock, KeyRound } from 'lucide-react';
import { authService } from '@/services/authService';
import { useAuth } from '@/context/AuthContext';

// Modal de troca de senha obrigatória no primeiro acesso (precisa_trocar_senha=true).
// Bloqueia o app até o usuário definir uma nova senha.
export default function TrocaSenhaModal() {
  const { recarregar, logout } = useAuth();
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirma, setConfirma] = useState('');
  const [salvando, setSalvando] = useState(false);

  const submeter = async (e) => {
    e.preventDefault();
    if (novaSenha.length < 6) {
      toast.error('A nova senha deve ter ao menos 6 caracteres.');
      return;
    }
    if (novaSenha !== confirma) {
      toast.error('A confirmação não confere com a nova senha.');
      return;
    }
    setSalvando(true);
    try {
      const res = await authService.trocarSenha(senhaAtual, novaSenha);
      if (!res?.success) throw new Error(res?.message || 'Falha ao trocar a senha');
      toast.success('Senha alterada com sucesso!');
      await recarregar();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Erro ao trocar a senha.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#152238] p-4 font-sans">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center">
              <KeyRound className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Defina uma nova senha</h2>
              <p className="text-xs text-slate-500">Primeiro acesso: por segurança, troque a senha temporária.</p>
            </div>
          </div>

          <form onSubmit={submeter} className="space-y-4 mt-5">
            <Campo
              label="Senha atual (temporária)"
              value={senhaAtual}
              onChange={setSenhaAtual}
              placeholder="••••••••"
            />
            <Campo label="Nova senha" value={novaSenha} onChange={setNovaSenha} placeholder="mín. 6 caracteres" />
            <Campo label="Confirmar nova senha" value={confirma} onChange={setConfirma} placeholder="repita a nova senha" />

            <button
              type="submit"
              disabled={salvando}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl transition-colors text-sm uppercase tracking-widest disabled:opacity-70"
            >
              {salvando ? 'Salvando...' : 'Salvar nova senha'}
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full text-center text-xs text-slate-400 hover:text-slate-600 transition"
            >
              Sair
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function Campo({ label, value, onChange, placeholder }) {
  return (
    <div className="space-y-1">
      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider ml-1">{label}</label>
      <div className="relative">
        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white transition-all text-slate-800"
          placeholder={placeholder}
          required
        />
      </div>
    </div>
  );
}
