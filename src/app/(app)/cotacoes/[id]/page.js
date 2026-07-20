'use client';

import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { FileText, BarChart3, History, CheckCircle2, Lock, ShoppingCart } from 'lucide-react';
import { cotacoesService } from '@/services/cotacoesService';
import { configuracoesService } from '@/services/configuracoesService';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import CotacaoEditor from '@/app/(app)/cotacoes/components/CotacaoEditor';
import ComparativoView from '@/app/(app)/cotacoes/components/ComparativoView';
import AprovacaoModal from '@/app/(app)/cotacoes/components/AprovacaoModal';
import { formatDateBR } from '@/utils/formatters';
import { pedidoDeCompra } from '@/utils/exportacao';
import { useExport } from '@/context/ExportContext';
import { usePermissions } from '@/context/PermissionContext';

const ABAS = [
  { id: 'editor', label: 'Preenchimento', icon: FileText },
  { id: 'comparativo', label: 'Quadro Comparativo', icon: BarChart3 },
  { id: 'historico', label: 'Histórico', icon: History },
];

export default function CotacaoDetalhePage() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const abaInicial = ['editor', 'comparativo', 'historico'].includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'editor';
  const [aba, setAba] = useState(abaInicial);
  const [aprovacaoAberta, setAprovacaoAberta] = useState(false);
  const { registrarCotacao, limparCotacao } = useExport();
  const { hasPermission } = usePermissions();

  const { data, isLoading, error } = useQuery({
    queryKey: ['cotacoes', 'detalhe', id],
    queryFn: () => cotacoesService.buscarPorId(id),
    enabled: !!id,
  });

  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });

  const gerarPedido = () => {
    const r = pedidoDeCompra(data.data, cfgResp?.data || {});
    if (r.semFornecedor) toast.error('Selecione/aprove um fornecedor para gerar o pedido.');
    else if (r.popupBloqueado) toast.error('Pop-up bloqueado. Permita pop-ups para gerar o pedido.');
  };

  // Registra a cotação aberta para o menu de Exportação global do Header.
  const cotacaoData = data?.data;
  useEffect(() => {
    if (cotacaoData) registrarCotacao(cotacaoData);
    return () => limparCotacao();
  }, [cotacaoData, registrarCotacao, limparCotacao]);

  if (isLoading) return <LoadingSpinner label="Carregando cotação..." className="py-20" />;
  if (error || !data?.data)
    return <div className="text-center text-sm text-rose-500 py-20">Cotação não encontrada.</div>;

  const cotacao = data.data;

  return (
    <div className="w-full mx-auto max-w-5xl xl:max-w-6xl 2xl:max-w-[1600px]">
      {/* Barra de abas + ação de aprovação */}
      <div className="flex items-center justify-between gap-2 mb-5 border-b border-slate-200 no-print">
        <div className="flex items-center gap-1">
          {ABAS.map((a) => {
            const Icon = a.icon;
            const ativo = aba === a.id;
            return (
              <button
                key={a.id}
                onClick={() => setAba(a.id)}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold uppercase tracking-wider transition border-b-2 -mb-px cursor-pointer ${
                  ativo
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className="w-4 h-4" />
                {a.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 mb-1">
          {cotacao.approvedSupplierId && (
            <button
              onClick={gerarPedido}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer"
              title="Gerar pedido de compra do fornecedor aprovado"
            >
              <ShoppingCart className="w-4 h-4" /> Pedido de Compra
            </button>
          )}
          {cotacao.locked ? (
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2">
              <Lock className="w-3.5 h-3.5" /> Bloqueada
            </span>
          ) : (
            hasPermission('cotacoes:aprovar') &&
            !['Aprovado', 'Aprovado pela Gerenciadora', 'Recusado'].includes(cotacao.status) && (
              <button
                onClick={() => setAprovacaoAberta(true)}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Aprovar
              </button>
            )
          )}
        </div>
      </div>

      <AnimatePresence>
        {aprovacaoAberta && <AprovacaoModal cotacao={cotacao} onClose={() => setAprovacaoAberta(false)} />}
      </AnimatePresence>

      {aba === 'editor' && <CotacaoEditor cotacao={cotacao} />}

      {/* Comparativo sempre montado: visível na aba, off-screen nas outras.
          Assim o export (PDF/PNG) funciona de qualquer aba, sem exigir abrir o Comparativo. */}
      <div
        style={aba === 'comparativo' ? undefined : { position: 'absolute', left: '-100000px', top: 0, width: '1200px' }}
        aria-hidden={aba !== 'comparativo'}
      >
        <ComparativoView cotacao={cotacao} />
      </div>

      {aba === 'historico' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
          <h2 className="text-sm font-bold text-slate-700 mb-3">Histórico</h2>
          {(cotacao.history || []).length === 0 ? (
            <p className="text-xs text-slate-400">Nenhum evento registrado.</p>
          ) : (
            <ul className="space-y-2.5">
              {cotacao.history.map((h) => (
                <li key={h.id} className="text-xs text-slate-600 flex gap-3">
                  <span className="text-slate-400 font-mono shrink-0 w-24">{formatDateBR(h.timestamp)}</span>
                  <div>
                    <p className="text-slate-700">{h.message}</p>
                    {h.justification && <p className="text-[11px] text-slate-400 italic">{h.justification}</p>}
                    {h.user && <p className="text-[10px] text-slate-400">por {h.user}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
