'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ChevronDown,
  ListFilter,
  CheckCircle2,
  Inbox,
  Calendar,
  Hash,
  FileText,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cotacoesService } from '@/services/cotacoesService';
import { controlesService } from '@/services/controlesService';
import { configuracoesService } from '@/services/configuracoesService';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { getRemainingDays } from '@/utils/prazo';
import { formatDateBR } from '@/utils/formatters';

// =============================================================
// Painel de Pendências (read-only) — categoriza itens em aberto,
// com badges de prazo em dias úteis, filtro e colapsar por categoria.
// Portado da seção "isPendingAccessUser" de ProjetoCRU/src/App.tsx.
// =============================================================

// Status considerados "em aberto".
const COTACAO_ABERTA = ['Pendente', 'Aguardando Fornecedor', 'Rascunho'];
const CONTROLE_ABERTO = ['Pendente', 'Pendência Fornecedor', 'Rascunho'];

// Definição das categorias exibidas (ordem importa).
const CATEGORIAS = [
  {
    id: 'quotations',
    title: 'Cotações',
    subtitle: 'Cotações pendentes de preenchimento ou aprovação',
    dot: 'bg-blue-500',
    match: (it) => it.type === 'quotation',
  },
  {
    id: 'signatures',
    title: 'Assinatura de contrato',
    subtitle: 'Contratos aguardando assinatura ou validação',
    dot: 'bg-indigo-500',
    match: (it) => it.type === 'control' && it.fillType === 'Assinatura de contrato',
  },
  {
    id: 'reviews',
    title: 'Revisão de contrato',
    subtitle: 'Contratos em fase de revisão',
    dot: 'bg-amber-500',
    match: (it) => it.type === 'control' && it.fillType === 'Revisão de contrato',
  },
  {
    id: 'decision',
    title: 'Decisão',
    subtitle: 'Controles aguardando uma decisão',
    dot: 'bg-fuchsia-500',
    match: (it) => it.type === 'control' && it.fillType === 'Decisão',
  },
  {
    id: 'retorno',
    title: 'Retorno',
    subtitle: 'Controles aguardando retorno',
    dot: 'bg-teal-500',
    match: (it) => it.type === 'control' && it.fillType === 'Retorno',
  },
  {
    id: 'others',
    title: 'Outros Controles',
    subtitle: 'Demais acompanhamentos e controles',
    dot: 'bg-purple-500',
    match: (it) =>
      it.type === 'control' &&
      !['Assinatura de contrato', 'Revisão de contrato', 'Decisão', 'Retorno'].includes(it.fillType),
  },
];

const FILTROS = [
  { value: 'all', label: 'Todas' },
  { value: 'quotations', label: 'Cotações' },
  { value: 'signatures', label: 'Assinatura' },
  { value: 'reviews', label: 'Revisão' },
  { value: 'decision', label: 'Decisão' },
  { value: 'retorno', label: 'Retorno' },
  { value: 'others', label: 'Outros' },
];

const isFrozen = (status) => status === 'Aguardando Fornecedor' || status === 'Pendência Fornecedor';

// Resolve o "estado de prazo" de um item para cor/rótulo do badge.
function resolveDeadline(item) {
  if (item.status === 'Rascunho') {
    return {
      key: 'draft',
      label: 'Rascunho',
      badge: 'bg-slate-100 text-slate-500 border-slate-200',
      dot: 'bg-slate-400',
      border: 'border-l-slate-300',
      grad: 'from-slate-50/60 to-white/80',
      ping: false,
    };
  }
  if (isFrozen(item.status) && item.frozenRemainingDays !== undefined && item.frozenRemainingDays !== null) {
    const d = item.remDays;
    return {
      key: 'frozen',
      label: `Pausado (${Math.abs(d)} ${Math.abs(d) === 1 ? 'dia restante' : 'dias restantes'})`,
      badge: 'bg-sky-50 text-sky-700 border-sky-200',
      dot: 'bg-sky-500',
      border: 'border-l-sky-400',
      grad: 'from-sky-50/60 to-white/80',
      ping: false,
    };
  }
  if (item.remDays < 0) {
    const days = Math.abs(item.remDays);
    return {
      key: 'overdue',
      label: `Atrasado ${days}d`,
      badge: 'bg-rose-50 text-rose-700 border-rose-200',
      dot: 'bg-rose-500',
      border: 'border-l-rose-500',
      grad: 'from-rose-50/60 to-white/80',
      ping: true,
    };
  }
  if (item.remDays === 0) {
    return {
      key: 'today',
      label: 'Vence Hoje',
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
      dot: 'bg-amber-500',
      border: 'border-l-amber-500',
      grad: 'from-amber-50/60 to-white/80',
      ping: true,
    };
  }
  return {
    key: 'ontime',
    label: `${item.remDays} ${item.remDays === 1 ? 'dia útil' : 'dias úteis'}`,
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
    border: 'border-l-emerald-500',
    grad: 'from-emerald-50/60 to-white/80',
    ping: true,
  };
}

export default function PendenciasPage() {
  const { data: cot, isLoading: l1 } = useQuery({
    queryKey: ['cotacoes', 'lista'],
    queryFn: () => cotacoesService.listar(),
  });
  const { data: ctrl, isLoading: l2 } = useQuery({
    queryKey: ['controles', 'lista'],
    queryFn: () => controlesService.listar(),
  });
  const { data: cfgResp, isLoading: l3 } = useQuery({
    queryKey: ['configuracoes'],
    queryFn: () => configuracoesService.obter(),
  });

  const [filtro, setFiltro] = useState('all');
  const [collapsed, setCollapsed] = useState({});

  const toggle = (id) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));

  // Monta a lista unificada de pendências com dias restantes calculados.
  const items = useMemo(() => {
    const cfg = cfgResp?.data || {};
    const prazoCompras = cfg.prazo_compras ?? 3;
    const prazoContratos = cfg.prazo_contratos ?? 5;

    const result = [];

    (cot?.data || [])
      .filter((q) => COTACAO_ABERTA.includes(q.status))
      .forEach((q) => {
        const limit =
          q.prazoDias !== undefined && q.prazoDias !== null
            ? q.prazoDias
            : q.formatType === 'Contratos' || q.formatType === 'Serviço'
            ? prazoContratos
            : prazoCompras;
        const remDays =
          q.status === 'Aguardando Fornecedor' &&
          q.frozenRemainingDays !== undefined &&
          q.frozenRemainingDays !== null
            ? q.frozenRemainingDays
            : getRemainingDays(q.createdAt || q.date, limit);
        result.push({
          id: q.id,
          type: 'quotation',
          number: q.number,
          title: q.title || 'Sem título',
          status: q.status,
          date: q.date || q.createdAt || '',
          remDays: remDays ?? 0,
          frozenRemainingDays: q.frozenRemainingDays,
        });
      });

    (ctrl?.data || [])
      .filter((c) => CONTROLE_ABERTO.includes(c.status))
      .forEach((c) => {
        const remDays =
          c.status === 'Pendência Fornecedor' &&
          c.frozenRemainingDays !== undefined &&
          c.frozenRemainingDays !== null
            ? c.frozenRemainingDays
            : getRemainingDays(c.date, prazoContratos);
        result.push({
          id: c.id,
          type: 'control',
          number: c.number,
          title: c.title || 'Sem título',
          status: c.status,
          date: c.date || '',
          remDays: remDays ?? 0,
          fillType: c.fillType || '',
          frozenRemainingDays: c.frozenRemainingDays,
        });
      });

    // Ordena: mais críticos primeiro (menor nº de dias restantes).
    return result.sort((a, b) => a.remDays - b.remDays);
  }, [cot, ctrl, cfgResp]);

  // Agrupa por categoria e aplica contagem.
  const categorias = useMemo(
    () =>
      CATEGORIAS.map((cat) => ({
        ...cat,
        items: items.filter(cat.match),
      })),
    [items]
  );

  const visiveis = useMemo(() => {
    const base = filtro === 'all' ? categorias : categorias.filter((c) => c.id === filtro);
    return base.filter((c) => c.items.length > 0);
  }, [categorias, filtro]);

  if (l1 || l2 || l3) return <LoadingSpinner label="Carregando pendências..." className="py-20" />;

  const total = items.length;

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2 font-display">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <span>Painel de Pendências</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Acompanhe as pendências ativas e os prazos de retorno em dias úteis.
        </p>
      </div>

      {/* Filtro por categoria */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200/70 shadow-sm">
        <div className="flex items-center gap-2">
          <ListFilter className="w-4 h-4 text-blue-600" />
          <label
            htmlFor="filtro-categoria"
            className="text-xs font-extrabold text-slate-500 tracking-wider uppercase"
          >
            Filtrar por categoria
          </label>
        </div>
        <div className="relative min-w-[220px] w-full sm:w-auto">
          <select
            id="filtro-categoria"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            className="w-full bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold py-2.5 pl-4 pr-10 rounded-xl border border-slate-200/80 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition appearance-none cursor-pointer"
          >
            {FILTROS.map((f) => {
              const count =
                f.value === 'all'
                  ? total
                  : (categorias.find((c) => c.id === f.value)?.items.length ?? 0);
              return (
                <option key={f.value} value={f.value}>
                  {f.label} ({count})
                </option>
              );
            })}
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-500">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Corpo */}
      <div className="space-y-6">
        {total === 0 ? (
          <EstadoVazio
            icon={<CheckCircle2 className="w-8 h-8" />}
            iconWrap="bg-emerald-50 text-emerald-600 border-emerald-100"
            titulo="Tudo em dia! 🎉"
            texto="Nenhuma pendência de cotação, assinatura, revisão ou retorno foi encontrada."
          />
        ) : visiveis.length === 0 ? (
          <EstadoVazio
            icon={<Inbox className="w-8 h-8" />}
            iconWrap="bg-slate-50 text-slate-400 border-slate-100"
            titulo="Nenhum item nesta categoria"
            texto="Não há pendências com esse filtro específico no momento."
          />
        ) : (
          visiveis.map((cat) => {
            const isCollapsed = !!collapsed[cat.id];
            return (
              <div
                key={cat.id}
                className="bg-white/50 p-4 rounded-2xl border border-slate-200/60 shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => toggle(cat.id)}
                  className="w-full flex flex-col text-left focus:outline-none group cursor-pointer"
                >
                  <div className="flex items-center gap-2 w-full">
                    <span className={`w-2.5 h-2.5 rounded-full ${cat.dot}`} />
                    <h2 className="text-xs font-extrabold text-slate-600 tracking-wider uppercase group-hover:text-slate-900 transition-colors">
                      {cat.title}
                    </h2>
                    <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full font-mono border border-slate-200/60 ml-2">
                      {cat.items.length} {cat.items.length === 1 ? 'item' : 'itens'}
                    </span>
                    <span className="ml-auto text-slate-400 group-hover:text-slate-600 transition-colors flex items-center">
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          isCollapsed ? '' : 'rotate-180'
                        }`}
                      />
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 font-medium pl-[18px]">{cat.subtitle}</p>
                </button>

                <AnimatePresence initial={false}>
                  {!isCollapsed && (
                    <motion.div
                      key="content"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="grid grid-cols-1 gap-3 pt-3">
                        {cat.items.map((item) => (
                          <ItemCard key={item.id} item={item} />
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// Cartão detalhado de um item de pendência.
function ItemCard({ item }) {
  const d = resolveDeadline(item);
  const badgeMain =
    item.type === 'control' ? item.fillType || 'Controle' : `#${item.number}`;

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/70 border-l-4 ${d.border} shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col group`}
    >
      {/* Cabeçalho do cartão */}
      <div
        className={`border-b border-slate-100 px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r ${d.grad}`}
      >
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-slate-700 bg-white shadow-3xs border border-slate-200/60 px-2.5 py-1 rounded-lg truncate">
          {item.type === 'control' ? (
            <FileText className="w-3 h-3 text-slate-400 shrink-0" />
          ) : (
            <Hash className="w-3 h-3 text-slate-400 shrink-0" />
          )}
          <span className="truncate">{badgeMain}</span>
        </span>

        <span
          className={`text-[10px] px-3 py-1 rounded-full font-bold uppercase border flex items-center gap-2 shrink-0 shadow-3xs ${d.badge}`}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            {d.ping && (
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${d.dot}`}
              />
            )}
            <span className={`relative inline-flex rounded-full h-2 w-2 ${d.dot}`} />
          </span>
          <span>{d.label}</span>
        </span>
      </div>

      {/* Corpo do cartão */}
      <div className="p-4 md:p-5 flex flex-col gap-4">
        <h3 className="text-sm md:text-base font-bold text-slate-800 leading-relaxed group-hover:text-blue-950 transition-colors">
          {item.title}
        </h3>

        <div className="h-px bg-slate-100 w-full" />

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-1 bg-slate-50/40 hover:bg-slate-50 border border-slate-100 p-3 rounded-xl transition">
            <span className="block text-[9px] uppercase font-extrabold text-slate-400 tracking-wider">
              Status Atual
            </span>
            <div className="flex items-center gap-2 text-slate-800 font-bold">
              <span className={`w-2 h-2 rounded-full shrink-0 ${d.dot}`} />
              <span className="truncate">{item.status}</span>
            </div>
          </div>
          <div className="space-y-1 bg-slate-50/40 hover:bg-slate-50 border border-slate-100 p-3 rounded-xl transition">
            <span className="block text-[9px] uppercase font-extrabold text-slate-400 tracking-wider">
              Data de Envio
            </span>
            <div className="flex items-center gap-1.5 text-slate-800 font-bold">
              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              <span>{formatDateBR(item.date)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Bloco de estado vazio reutilizável.
function EstadoVazio({ icon, iconWrap, titulo, texto }) {
  return (
    <div className="bg-white border border-slate-200/70 rounded-2xl p-10 text-center shadow-sm max-w-md mx-auto my-4">
      <div
        className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 border ${iconWrap}`}
      >
        {icon}
      </div>
      <h3 className="text-sm font-bold text-slate-800">{titulo}</h3>
      <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{texto}</p>
    </div>
  );
}
