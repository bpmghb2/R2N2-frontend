'use client';

import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { FileText, RefreshCw, CheckCircle2, History } from 'lucide-react';
import { controlesService } from '@/services/controlesService';

// Modal "Novo Controle de Demanda" — escolha do tipo de preenchimento
// no mesmo formato do "Novo Quadro Comparativo" (cards 2×2, sem select list).
const TIPOS = [
  {
    id: 'Assinatura de contrato',
    icon: FileText,
    titulo: 'Assinatura de contrato',
    descricao: 'Registro do status de assinatura de contratos, termos aditivos e parcerias.',
  },
  {
    id: 'Revisão de contrato',
    icon: RefreshCw,
    titulo: 'Revisão de contrato',
    descricao: 'Acompanhamento de minutas jurídicas, revisões de cláusulas e ajustes contratuais.',
  },
  {
    id: 'Decisão',
    icon: CheckCircle2,
    titulo: 'Decisão',
    descricao: 'Registro de decisões estratégicas de diretoria, aprovação de verba ou deliberações.',
  },
  {
    id: 'Retorno',
    icon: History,
    titulo: 'Retorno',
    descricao: 'Controle de retorno de propostas, esclarecimento de dúvidas ou pendências diversas.',
  },
];

export default function NovoControleModal({ onClose }) {
  const router = useRouter();
  const qc = useQueryClient();

  const criar = useMutation({
    mutationFn: (fillType) => {
      const hoje = new Date().toISOString().split('T')[0];
      return controlesService.criar({
        title: 'Novo Controle',
        fillType,
        date: hoje,
        status: 'Rascunho',
        history: [],
      });
    },
    onSuccess: (res) => {
      toast.success('Controle criado');
      qc.invalidateQueries({ queryKey: ['controles'] });
      onClose();
      const id = res?.data?.id;
      router.push(id ? `/controles/${id}` : '/controles');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao criar controle'),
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
        className="bg-white rounded-2xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col p-6"
      >
        <h3 className="font-display font-medium text-sm tracking-wider uppercase mb-1 text-slate-950">
          Novo Controle de Demanda
        </h3>
        <p className="text-slate-500 mb-5">Escolha o tipo de preenchimento para o novo controle de demanda.</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {TIPOS.map(({ id, icon: Icon, titulo, descricao }) => (
            <button
              key={id}
              onClick={() => !criar.isPending && criar.mutate(id)}
              disabled={criar.isPending}
              className="flex items-start gap-4 p-4 rounded-xl border border-slate-200 hover:border-slate-400 bg-white hover:bg-slate-50 transition text-left cursor-pointer group disabled:opacity-60"
            >
              <div className="p-3 bg-slate-100 rounded-lg group-hover:bg-slate-200 transition shrink-0">
                <Icon className="w-5 h-5 text-slate-700" />
              </div>
              <div>
                <h4 className="font-semibold text-sm text-slate-900 mb-0.5 group-hover:text-slate-950">{titulo}</h4>
                <p className="text-slate-500 text-[11px] leading-relaxed">{descricao}</p>
              </div>
            </button>
          ))}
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
