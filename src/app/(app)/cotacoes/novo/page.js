'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { cotacoesService } from '@/services/cotacoesService';

export default function NovaCotacaoPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    title: 'Nova Cotação',
    projectName: '',
    clientName: '',
    engineerName: '',
    formatType: 'Compras',
    date: new Date().toISOString().split('T')[0],
    status: 'Rascunho',
    suppliers: [],
    items: [],
    inclusions: [],
    exclusions: [],
  });

  const criar = useMutation({
    mutationFn: () => cotacoesService.criar(form),
    onSuccess: (res) => {
      toast.success('Cotação criada');
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
      const id = res?.data?.id;
      router.replace(id ? `/cotacoes/${id}` : '/cotacoes');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao criar cotação'),
  });

  const set = (k, v) => setForm({ ...form, [k]: v });

  return (
    <div className="max-w-xl mx-auto w-full">
      <h1 className="text-xl font-bold text-slate-800 font-display mb-5">Nova cotação</h1>
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-3">
        <Campo label="Título" value={form.title} onChange={(v) => set('title', v)} />
        <Campo label="Projeto" value={form.projectName} onChange={(v) => set('projectName', v)} />
        <Campo label="Cliente" value={form.clientName} onChange={(v) => set('clientName', v)} />
        <Campo label="Engenheiro" value={form.engineerName} onChange={(v) => set('engineerName', v)} />
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Tipo</label>
          <select
            value={form.formatType}
            onChange={(e) => set('formatType', e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
          >
            <option>Compras</option>
            <option>Serviço</option>
            <option>Contratos</option>
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={() => router.back()} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">
            Cancelar
          </button>
          <button
            onClick={() => criar.mutate()}
            disabled={criar.isPending}
            className="px-4 py-2 rounded-lg text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60"
          >
            {criar.isPending ? 'Criando...' : 'Criar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Campo({ label, value, onChange }) {
  return (
    <div>
      <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">{label}</label>
      <input
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
      />
    </div>
  );
}
