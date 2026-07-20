'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { controlesService } from '@/services/controlesService';

const TIPOS = ['Assinatura de contrato', 'Revisão de contrato', 'Decisão', 'Retorno'];

export default function NovoControlePage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    title: 'Novo Controle',
    fillType: 'Assinatura de contrato',
    date: new Date().toISOString().split('T')[0],
    status: 'Rascunho',
    history: [],
  });

  const criar = useMutation({
    mutationFn: () => controlesService.criar(form),
    onSuccess: (res) => {
      toast.success('Controle criado');
      qc.invalidateQueries({ queryKey: ['controles'] });
      const id = res?.data?.id;
      router.replace(id ? `/controles/${id}` : '/controles');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao criar controle'),
  });

  const set = (k, v) => setForm({ ...form, [k]: v });

  return (
    <div className="max-w-xl mx-auto w-full">
      <h1 className="text-xl font-bold text-slate-800 font-display mb-5">Novo controle</h1>
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Título</label>
          <input
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">Tipo</label>
          <select
            value={form.fillType}
            onChange={(e) => set('fillType', e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
          >
            {TIPOS.map((t) => (
              <option key={t}>{t}</option>
            ))}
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
