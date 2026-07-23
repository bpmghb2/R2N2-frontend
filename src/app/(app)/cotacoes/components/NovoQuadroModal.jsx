'use client';

import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { Package, Briefcase } from 'lucide-react';
import { cotacoesService } from '@/services/cotacoesService';
import { configuracoesService } from '@/services/configuracoesService';

// Modal "Novo Quadro Comparativo" — escolha do formato ao criar cotação (portado do original).
export default function NovoQuadroModal({ onClose }) {
  const router = useRouter();
  const qc = useQueryClient();

  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const cfg = cfgResp?.data || {};
  const prazoCompras = cfg.prazo_compras ?? 3;
  const prazoContratos = cfg.prazo_contratos ?? 5;

  const criar = useMutation({
    mutationFn: (formatType) => {
      const hoje = new Date().toISOString().split('T')[0];
      return cotacoesService.criar({
        title: formatType === 'Serviço' ? 'Quadro Comparativo de Serviços' : 'Quadro Comparativo de Insumos',
        formatType,
        prazoDias: formatType === 'Serviço' ? prazoContratos : prazoCompras,
        // Projeto/Obra e Cliente vêm das Configurações (como no ProjetoCRU) — não são editáveis na cotação.
        projectName: cfg.default_project_name || '',
        clientName: cfg.client_identification || '',
        date: hoje,
        status: 'Rascunho',
        suppliers: [],
        items: [],
        inclusions: [],
        exclusions: [],
        history: [],
      });
    },
    onSuccess: (res) => {
      toast.success('Cotação criada');
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
      onClose();
      const id = res?.data?.id;
      router.push(id ? `/cotacoes/${id}` : '/cotacoes');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao criar cotação'),
  });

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
        className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col p-6"
      >
        <h3 className="font-display font-medium text-sm tracking-wider uppercase mb-1 text-slate-950">
          Novo Quadro Comparativo
        </h3>
        <p className="text-slate-500 mb-5">Escolha o formato da nova cotação para aplicar as configurações ideais.</p>

        <div className="grid grid-cols-1 gap-4">
          <button
            onClick={() => !criar.isPending && criar.mutate('Compras')}
            disabled={criar.isPending}
            className="flex items-start gap-4 p-4 rounded-xl border border-slate-200 hover:border-slate-400 bg-white hover:bg-slate-50 transition text-left cursor-pointer group disabled:opacity-60"
          >
            <div className="p-3 bg-slate-100 rounded-lg group-hover:bg-slate-200 transition shrink-0">
              <Package className="w-5 h-5 text-slate-700" />
            </div>
            <div>
              <h4 className="font-semibold text-sm text-slate-900 mb-0.5 group-hover:text-slate-950">Insumos (Compras)</h4>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Cotações de materiais, insumos de obras, equipamentos e compras em geral. Prazo padrão de resposta:{' '}
                <strong className="text-slate-700">{prazoCompras} dias úteis</strong>.
              </p>
            </div>
          </button>

          <button
            onClick={() => !criar.isPending && criar.mutate('Serviço')}
            disabled={criar.isPending}
            className="flex items-start gap-4 p-4 rounded-xl border border-slate-200 hover:border-slate-400 bg-white hover:bg-slate-50 transition text-left cursor-pointer group disabled:opacity-60"
          >
            <div className="p-3 bg-slate-100 rounded-lg group-hover:bg-slate-200 transition shrink-0">
              <Briefcase className="w-5 h-5 text-slate-700" />
            </div>
            <div>
              <h4 className="font-semibold text-sm text-slate-900 mb-0.5 group-hover:text-slate-950">Serviço</h4>
              <p className="text-slate-500 text-[11px] leading-relaxed">
                Contratação de subempreiteiros, prestadores de serviço e consultorias técnicas. Prazo padrão de resposta:{' '}
                <strong className="text-slate-700">{prazoContratos} dias úteis</strong>.
              </p>
            </div>
          </button>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            disabled={criar.isPending}
            className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer disabled:opacity-60"
          >
            {criar.isPending ? 'Criando...' : 'Cancelar'}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
