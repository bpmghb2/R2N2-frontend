'use client';

import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { cotacoesService } from '@/services/cotacoesService';
import { configuracoesService } from '@/services/configuracoesService';
import { formatBRL } from '@/utils/formatters';

// Total do fornecedor = Σ(quantidade × preço) + frete + impostos.
function totalFornecedor(cotacao, supplier) {
  if (!supplier) return 0;
  const sub = (cotacao.items || []).reduce((acc, it) => {
    const p = it?.prices?.[supplier.id];
    return acc + (Number(it?.quantity) || 0) * (Number(p) || 0);
  }, 0);
  return sub + (Number(supplier.freight) || 0) + (Number(supplier.taxes) || 0);
}

// Vencedor = menor total > 0.
function vencedor(cotacao) {
  let min = Infinity;
  let w = null;
  (cotacao.suppliers || []).forEach((s) => {
    const t = totalFornecedor(cotacao, s);
    if (t > 0 && t < min) {
      min = t;
      w = s;
    }
  });
  return w;
}

export default function AprovacaoModal({ cotacao, onClose, onAprovado }) {
  const qc = useQueryClient();
  const suppliers = cotacao.suppliers || [];

  const recomendadoId = cotacao.managerChoiceSupplierId || vencedor(cotacao)?.id || '';

  const [dataAprovacao, setDataAprovacao] = useState(new Date().toISOString().split('T')[0]);
  const [fornecedorId, setFornecedorId] = useState(recomendadoId);
  const [justificativa, setJustificativa] = useState('');

  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const alcada = Number(cfgResp?.data?.alcada_gerenciadora_max_valor) || 0;

  const fornecedorEscolhido = suppliers.find((s) => s.id === fornecedorId);
  const totalEscolhido = fornecedorEscolhido ? totalFornecedor(cotacao, fornecedorEscolhido) : 0;
  const isDivergente = fornecedorId && recomendadoId && fornecedorId !== recomendadoId;

  // Alçada da gerenciadora: total > 0 e < limite → "Aprovado pela Gerenciadora".
  const statusFinal = useMemo(() => {
    if (totalEscolhido > 0 && alcada > 0 && totalEscolhido < alcada) return 'Aprovado pela Gerenciadora';
    return 'Aprovado';
  }, [totalEscolhido, alcada]);

  const aprovar = useMutation({
    mutationFn: () =>
      cotacoesService.aprovar(cotacao.id, {
        approvedSupplierId: fornecedorId,
        justificativa: isDivergente ? justificativa.trim() : undefined,
        statusFinal,
      }),
    onSuccess: (res) => {
      toast.success(`Cotação aprovada (${statusFinal}).`);
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
      if (onAprovado && res?.data) onAprovado(res.data);
      onClose();
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao aprovar a cotação.'),
  });

  const confirmar = () => {
    if (!fornecedorId) {
      toast.error('Selecione o fornecedor adquirido.');
      return;
    }
    if (isDivergente && !justificativa.trim()) {
      toast.error('Justificativa obrigatória quando o fornecedor comprado difere do recomendado.');
      return;
    }
    aprovar.mutate();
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
        <h3 className="font-display font-medium text-lg tracking-wider uppercase mb-2">Aprovação</h3>
        <p className="text-slate-500 mb-4">
          Informe a data de aprovação e o fornecedor adquirido para travar a cotação.
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">
              Data da Aprovação
            </label>
            <input
              type="date"
              value={dataAprovacao}
              onChange={(e) => setDataAprovacao(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800"
            />
          </div>

          {suppliers.length > 0 && (
            <div>
              <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">
                Qual fornecedor será comprado?
              </label>
              <select
                value={fornecedorId}
                onChange={(e) => setFornecedorId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-white text-slate-800 font-medium"
              >
                <option value="">Nenhum / Selecione</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} — {formatBRL(totalFornecedor(cotacao, sup))}
                  </option>
                ))}
              </select>
            </div>
          )}

          {isDivergente && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
              <label className="block text-amber-600 text-[10px] font-bold uppercase tracking-wider mb-1">
                Motivo da divergência (Diferente da recomendação)
              </label>
              <textarea
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                rows={2}
                className="w-full px-3 py-2 border border-amber-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500 bg-amber-50/20 text-slate-800 text-[11px] font-medium"
                placeholder="Informe por que foi selecionado um fornecedor diferente do recomendado pela gerenciadora..."
              />
            </motion.div>
          )}

          {/* Alçada da gerenciadora */}
          {fornecedorId && (
            <div
              className={`text-[11px] rounded-lg border px-3 py-2 ${
                statusFinal === 'Aprovado pela Gerenciadora'
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
            >
              Total do fornecedor: <strong>{formatBRL(totalEscolhido)}</strong>
              {alcada > 0 && (
                <>
                  {' '}· Alçada: <strong>{formatBRL(alcada)}</strong>
                </>
              )}
              <br />
              Status ao aprovar: <strong>{statusFinal}</strong>
              {statusFinal === 'Aprovado pela Gerenciadora' && ' (abaixo da alçada da gerenciadora)'}
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button onClick={onClose} className="px-4 py-2 text-slate-500 hover:text-slate-800 cursor-pointer">
            Cancelar
          </button>
          <button
            onClick={confirmar}
            disabled={aprovar.isPending}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
          >
            {aprovar.isPending ? 'Aprovando...' : 'Concluir'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
