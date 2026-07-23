'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname, useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Search, Download } from 'lucide-react';
import { cotacoesService } from '@/services/cotacoesService';
import { controlesService } from '@/services/controlesService';
import { configuracoesService } from '@/services/configuracoesService';
import { usePermissions } from '@/context/PermissionContext';
import StatusBadge from '@/components/ui/StatusBadge';
import PrazoBadge from '@/components/ui/PrazoBadge';
import { formatDateBR } from '@/utils/formatters';
import { getRemainingDays } from '@/utils/prazo';
import { relatorioCotacoesFiltradas } from '@/utils/exportacao';

const EM_ANDAMENTO = ['Rascunho', 'Pendente', 'Aguardando Fornecedor', 'Pendência Fornecedor', 'Em Andamento'];
const CONGELADO = ['Aguardando Fornecedor', 'Pendência Fornecedor'];
const PENDENTES = ['Pendente', 'Aguardando Fornecedor', 'Pendência Fornecedor', 'Em Andamento'];
const APROVADAS = ['Aprovado', 'Aprovado pela Gerenciadora', 'Concluído'];

// Mapeia o parâmetro ?status= (vindo do dashboard) para o filtro da lista.
function filtroDoParam(status) {
  if (status === 'todas') return 'all';
  if (status === 'pendentes') return 'pendentes';
  if (status === 'aprovadas') return 'aprovadas';
  return null;
}

export default function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams();
  const { podeControles } = usePermissions();

  const searchParams = useSearchParams();
  const secao = pathname.startsWith('/controles') ? 'controls' : 'quotations';
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('ongoing');

  // Aplica o filtro vindo do dashboard (?status=todas|pendentes|aprovadas).
  const statusParam = searchParams.get('status');
  useEffect(() => {
    const f = filtroDoParam(statusParam);
    if (f) setFiltroStatus(f);
  }, [statusParam]);

  // Sugestão inicial do filtro de datas: final = hoje, inicial = hoje - 30 dias.
  // Em useEffect (cliente) para não divergir na hidratação (SSR).
  useEffect(() => {
    const ymd = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const hoje = new Date();
    const inicio = new Date();
    inicio.setDate(inicio.getDate() - 30);
    setDataInicio(ymd(inicio));
    setDataFim(ymd(hoje));
  }, []);
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');

  const { data: cotacoesResp } = useQuery({
    queryKey: ['cotacoes', 'lista'],
    queryFn: () => cotacoesService.listar(),
    enabled: secao === 'quotations',
  });
  const { data: controlesResp } = useQuery({
    queryKey: ['controles', 'lista'],
    queryFn: () => controlesService.listar(),
    enabled: secao === 'controls',
  });
  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const cfg = cfgResp?.data || {};
  const prazoCompras = cfg.prazo_compras ?? 3;
  const prazoContratos = cfg.prazo_contratos ?? 5;

  // Dias restantes (dias úteis) de um item, respeitando congelamento.
  const diasRestantes = (it) => {
    if (it.status === 'Rascunho') return null;
    if (CONGELADO.includes(it.status) && it.frozenRemainingDays != null) return it.frozenRemainingDays;
    const limite =
      secao === 'controls'
        ? prazoContratos
        : it.prazoDias != null
        ? it.prazoDias
        : it.formatType === 'Contratos' || it.formatType === 'Serviço'
        ? prazoContratos
        : prazoCompras;
    return getRemainingDays(it.createdAt || it.date, limite);
  };

  const itens = useMemo(() => {
    const lista = (secao === 'quotations' ? cotacoesResp?.data : controlesResp?.data) || [];
    const q = busca.trim().toLowerCase();
    return lista.filter((it) => {
      if (filtroStatus === 'ongoing' && !EM_ANDAMENTO.includes(it.status)) return false;
      if (filtroStatus === 'pendentes' && !PENDENTES.includes(it.status)) return false;
      if (filtroStatus === 'aprovadas' && !APROVADAS.includes(it.status)) return false;
      const d = (it.date || '').split('T')[0];
      if (dataInicio && d && d < dataInicio) return false;
      if (dataFim && d && d > dataFim) return false;
      if (!q) return true;
      return (
        String(it.number || '').toLowerCase().includes(q) ||
        String(it.title || '').toLowerCase().includes(q) ||
        String(it.clientName || it.filledBy || '').toLowerCase().includes(q)
      );
    });
  }, [secao, cotacoesResp, controlesResp, busca, filtroStatus, dataInicio, dataFim]);

  const idAtivo = params?.id;

  const exportarFiltro = () => {
    const r = relatorioCotacoesFiltradas(itens, cfg);
    if (r.vazio) toast.info('Nenhuma cotação no filtro atual.');
    else if (r.popupBloqueado) toast.error('Pop-up bloqueado. Permita pop-ups para exportar.');
  };

  return (
    <aside className="no-print w-full lg:w-80 lg:h-full lg:min-h-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-5 flex flex-col shrink-0 gap-5 lg:overflow-hidden">
      {podeControles && (
        <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200 shrink-0 select-none">
          <button
            type="button"
            onClick={() => router.push('/cotacoes')}
            className={`flex-1 text-[10.5px] font-bold py-1.5 px-3 rounded-md transition duration-150 uppercase tracking-wide cursor-pointer text-center ${
              secao === 'quotations' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Cotações
          </button>
          <button
            type="button"
            onClick={() => router.push('/controles')}
            className={`flex-1 text-[10.5px] font-bold py-1.5 px-3 rounded-md transition duration-150 uppercase tracking-wide cursor-pointer text-center ${
              secao === 'controls' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Controles
          </button>
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
        <input
          type="text"
          placeholder={secao === 'controls' ? 'Buscar controle por Nº, título, criador...' : 'Buscar por Nº, título, fornecedor...'}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 transition"
        />
      </div>

      {/* Filtro de datas início/fim */}
      <div className="flex items-center gap-2">
        <input
          type="date"
          value={dataInicio}
          onChange={(e) => setDataInicio(e.target.value)}
          title="Data inicial"
          className="flex-1 px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 transition text-slate-600"
        />
        <span className="text-slate-300 text-xs">-</span>
        <input
          type="date"
          value={dataFim}
          onChange={(e) => setDataFim(e.target.value)}
          title="Data final"
          className="flex-1 px-2 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-400 transition text-slate-600"
        />
      </div>

      <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
        <button
          onClick={() => setFiltroStatus('all')}
          className={`flex-1 text-[10.5px] font-bold py-1 px-2 rounded-md transition duration-150 uppercase tracking-wide cursor-pointer text-center ${
            filtroStatus === 'all' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Todas
        </button>
        <button
          onClick={() => setFiltroStatus('ongoing')}
          className={`flex-1 text-[10.5px] font-bold py-1 px-2 rounded-md transition duration-150 uppercase tracking-wide cursor-pointer text-center ${
            filtroStatus === 'ongoing' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Em Andamento
        </button>
      </div>

      <div className="lg:flex-1 lg:min-h-0 overflow-visible lg:overflow-y-auto space-y-2.5 pr-1">
        <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono uppercase mb-1">
          <span>{itens.length} registros</span>
          {secao === 'quotations' && (
            <button
              onClick={exportarFiltro}
              disabled={itens.length === 0}
              className="flex items-center gap-1 text-[9.5px] font-sans font-bold bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 text-white disabled:text-slate-400 px-2 py-1 rounded transition uppercase tracking-wider cursor-pointer"
              title="Exportar todas as cotações filtradas"
            >
              <Download className="w-3 h-3" />
              Exportar Filtro
            </button>
          )}
        </div>
        {itens.length === 0 ? (
          <div className="text-center text-xs text-slate-400 py-8">Nenhum registro.</div>
        ) : (
          itens.map((it) => {
            const ativo = it.id === idAtivo;
            const dias = diasRestantes(it);
            const pausado = CONGELADO.includes(it.status);
            return (
              <button
                key={it.id}
                onClick={() => router.push(`/${secao === 'controls' ? 'controles' : 'cotacoes'}/${it.id}`)}
                className={`w-full text-left p-3 rounded-lg border transition cursor-pointer ${
                  ativo
                    ? 'bg-slate-900 border-slate-900 text-white shadow'
                    : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className={`text-[11px] font-mono font-bold ${ativo ? 'text-slate-200' : 'text-slate-500'}`}>
                    {it.number}
                  </span>
                  <StatusBadge status={it.status} />
                </div>
                <p className={`text-xs font-semibold leading-snug line-clamp-2 ${ativo ? 'text-white' : 'text-slate-800'}`}>
                  {it.title || 'Sem título'}
                </p>
                <div className="flex items-center justify-between gap-2 mt-1.5">
                  <p className={`text-[10.5px] ${ativo ? 'text-slate-300' : 'text-slate-400'}`}>
                    {formatDateBR(it.date)} {it.clientName ? `· ${it.clientName}` : ''}
                  </p>
                  {dias !== null && <PrazoBadge dias={dias} pausado={pausado} />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
