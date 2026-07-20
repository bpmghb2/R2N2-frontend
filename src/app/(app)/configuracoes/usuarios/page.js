'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UserPlus, Trash2, Pencil, X } from 'lucide-react';
import { usuariosService } from '@/services/usuariosService';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

const PERFIS = ['administrador', 'ti', 'gestor', 'padrao', 'visitante', 'cliente'];
const VAZIO = { nome: '', email: '', senha: '', perfil: 'padrao', acesso_configuracoes: false, acesso_controles: false };

export default function UsuariosPage() {
  const qc = useQueryClient();
  const { usuario: eu } = useAuth();
  const [form, setForm] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['usuarios', 'lista'],
    queryFn: () => usuariosService.listar(),
  });

  const salvar = useMutation({
    mutationFn: async (f) => {
      if (f.id) {
        // atualizar aceita apenas dados cadastrais; a senha vai por endpoint próprio.
        await usuariosService.atualizar(f.id, {
          nome: f.nome,
          perfil: f.perfil,
          acesso_configuracoes: f.acesso_configuracoes,
          acesso_controles: f.acesso_controles,
        });
        if (f.senha && f.senha.trim()) {
          await usuariosService.redefinirSenha(f.id, { senha: f.senha.trim() });
        }
        return { atualizado: true };
      }
      return usuariosService.criar(f);
    },
    onSuccess: () => {
      toast.success('Usuário salvo');
      qc.invalidateQueries({ queryKey: ['usuarios'] });
      setForm(null);
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao salvar'),
  });

  // Edição de perfil inline (por linha da tabela).
  const atualizarPerfil = useMutation({
    mutationFn: ({ id, perfil }) => usuariosService.atualizar(id, { perfil }),
    onSuccess: () => {
      toast.success('Perfil atualizado');
      qc.invalidateQueries({ queryKey: ['usuarios'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao atualizar perfil'),
  });

  const remover = useMutation({
    mutationFn: (id) => usuariosService.remover(id),
    onSuccess: () => {
      toast.success('Usuário removido');
      qc.invalidateQueries({ queryKey: ['usuarios'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao remover'),
  });

  if (isLoading) return <LoadingSpinner label="Carregando usuários..." className="py-20" />;
  const usuarios = data?.data || [];

  return (
    <div className="max-w-5xl mx-auto w-full">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-bold text-slate-800 font-display">Usuários</h1>
        <button
          onClick={() => setForm({ ...VAZIO })}
          className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition"
        >
          <UserPlus className="w-4 h-4" /> Novo usuário
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
            <tr>
              <th className="text-left px-4 py-3 font-semibold">Nome</th>
              <th className="text-left px-4 py-3 font-semibold">E-mail</th>
              <th className="text-left px-4 py-3 font-semibold">Perfil</th>
              <th className="text-center px-4 py-3 font-semibold">Config.</th>
              <th className="text-center px-4 py-3 font-semibold">Controles</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {usuarios.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-slate-800">{u.nome}</td>
                <td className="px-4 py-3 text-slate-600">{u.email}</td>
                <td className="px-4 py-3">
                  <select
                    value={u.perfil}
                    onChange={(e) => atualizarPerfil.mutate({ id: u.id, perfil: e.target.value })}
                    disabled={u.id === eu?.id}
                    title={u.id === eu?.id ? 'Você não pode alterar o próprio perfil' : 'Alterar perfil'}
                    className="text-[11px] font-semibold uppercase text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-1.5 py-1 focus:outline-none focus:ring-1 focus:ring-slate-400 disabled:opacity-60 cursor-pointer"
                  >
                    {PERFIS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-center">{u.acesso_configuracoes ? '✅' : '—'}</td>
                <td className="px-4 py-3 text-center">{u.acesso_controles ? '✅' : '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => setForm({ ...u, senha: '' })}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {u.id !== eu?.id && (
                      <button
                        onClick={() => {
                          if (confirm(`Remover ${u.nome}?`)) remover.mutate(u.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500"
                        title="Remover"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-slate-800">{form.id ? 'Editar usuário' : 'Novo usuário'}</h2>
              <button onClick={() => setForm(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <Campo label="Nome" value={form.nome} onChange={(v) => setForm({ ...form, nome: v })} />
              <div>
                <Campo label="E-mail ou usuário" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
                <p className="text-[10px] text-slate-400 mt-1 ml-1">
                  Sem <code className="font-mono">@</code> o sistema completa com <code className="font-mono">@system.local</code>.
                </p>
              </div>
              <Campo
                label={form.id ? 'Nova senha (deixe em branco p/ manter)' : 'Senha'}
                type="password"
                value={form.senha}
                onChange={(v) => setForm({ ...form, senha: v })}
              />
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Perfil</label>
                <select
                  value={form.perfil}
                  onChange={(e) => setForm({ ...form, perfil: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                >
                  {PERFIS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.acesso_configuracoes}
                    onChange={(e) => setForm({ ...form, acesso_configuracoes: e.target.checked })}
                  />
                  Configurações
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.acesso_controles}
                    onChange={(e) => setForm({ ...form, acesso_controles: e.target.checked })}
                  />
                  Controles
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setForm(null)} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">
                Cancelar
              </button>
              <button
                onClick={() => salvar.mutate(form)}
                disabled={salvar.isPending}
                className="px-4 py-2 rounded-lg text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60"
              >
                {salvar.isPending ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Campo({ label, value, onChange, type = 'text' }) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">{label}</label>
      <input
        type={type}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
      />
    </div>
  );
}
