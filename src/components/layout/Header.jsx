'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Bell,
  PlusSquare,
  PlusCircle,
  Settings,
  Users,
  LogOut,
  ChevronDown,
  LayoutDashboard,
  Download,
  Printer,
  Copy,
  AlertTriangle,
  Calendar,
  ListFilter,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '@/context/AuthContext';
import { usePermissions } from '@/context/PermissionContext';
import { useExport } from '@/context/ExportContext';
import { cotacoesService } from '@/services/cotacoesService';
import { controlesService } from '@/services/controlesService';
import { configuracoesService } from '@/services/configuracoesService';
import {
  SHEET_ID,
  exportarPNG,
  exportarPDF,
  copiarTextoEmail,
  copiarPendencias,
  relatorioVencidos,
} from '@/utils/exportacao';
import { getRemainingDays } from '@/utils/prazo';
import { formatDateBR } from '@/utils/formatters';
import NovoQuadroModal from '@/app/(app)/cotacoes/components/NovoQuadroModal';
import NovoControleModal from '@/app/(app)/controles/components/NovoControleModal';

// Itens do sino: cotações/controles em aberto vencidos ou vencendo hoje.
function calcularNotificacoes(cotacoes, controles, cfg) {
  const prazoCompras = cfg.prazo_compras ?? 3;
  const prazoContratos = cfg.prazo_contratos ?? 5;
  const itens = [];

  (cotacoes || [])
    .filter((q) => ['Pendente', 'Aguardando Fornecedor'].includes(q.status))
    .forEach((q) => {
      const limite =
        q.prazoDias != null
          ? q.prazoDias
          : q.formatType === 'Contratos' || q.formatType === 'Serviço'
          ? prazoContratos
          : prazoCompras;
      const rem =
        q.status === 'Aguardando Fornecedor' && q.frozenRemainingDays != null
          ? q.frozenRemainingDays
          : getRemainingDays(q.createdAt || q.date, limite);
      if (rem <= 0) itens.push({ id: q.id, tipo: 'quotation', number: q.number, title: q.title, remDays: rem, date: q.date });
    });

  (controles || [])
    .filter((c) => ['Pendente', 'Pendência Fornecedor', 'Em Andamento'].includes(c.status))
    .forEach((c) => {
      const rem =
        c.status === 'Pendência Fornecedor' && c.frozenRemainingDays != null
          ? c.frozenRemainingDays
          : getRemainingDays(c.date, prazoContratos);
      if (rem <= 0) itens.push({ id: c.id, tipo: 'control', number: c.number, title: c.title, remDays: rem, date: c.date });
    });

  return itens.sort((a, b) => a.remDays - b.remDays);
}

// Header do workspace — cores/estrutura portadas do App.tsx original (#0B192C).
export default function Header() {
  const router = useRouter();
  const { usuario, logout } = useAuth();
  const { hasPermission, podeControles, podeConfiguracoes } = usePermissions();
  const { activeQuote } = useExport();
  const [menuUsuario, setMenuUsuario] = useState(false);
  const [menuExport, setMenuExport] = useState(false);
  const [novoQuadroAberto, setNovoQuadroAberto] = useState(false);
  const [novoControleAberto, setNovoControleAberto] = useState(false);

  const nome = usuario?.nome || usuario?.email?.split('@')[0] || 'Usuário';

  // Dados para Copiar Pendências / Relatório de Vencidos (compartilham cache com a Sidebar).
  const { data: cotResp } = useQuery({ queryKey: ['cotacoes', 'lista'], queryFn: () => cotacoesService.listar() });
  const { data: ctrlResp } = useQuery({ queryKey: ['controles', 'lista'], queryFn: () => controlesService.listar() });
  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const cfg = cfgResp?.data || {};

  const [menuNotif, setMenuNotif] = useState(false);
  const notificacoes = calcularNotificacoes(cotResp?.data, ctrlResp?.data, cfg);

  const getSheet = () => document.getElementById(SHEET_ID);

  const baixarPNG = async () => {
    if (!activeQuote) {
      toast.error('Abra uma cotação para exportar.');
      return;
    }
    const el = getSheet();
    if (!el) {
      toast.error('Adicione fornecedores e itens à cotação para gerar o comparativo.');
      return;
    }
    toast.info('Gerando PNG...');
    try {
      await exportarPNG(el, activeQuote, cfg);
      toast.success('Imagem PNG baixada com sucesso!');
    } catch {
      toast.error('Erro ao exportar PNG.');
    }
  };

  const baixarPDF = async () => {
    if (!activeQuote) {
      toast.error('Abra uma cotação para exportar.');
      return;
    }
    const el = getSheet();
    if (!el) {
      toast.error('Adicione fornecedores e itens à cotação para gerar o comparativo.');
      return;
    }
    toast.info('Gerando PDF...');
    try {
      await exportarPDF(el, activeQuote, cfg);
      toast.success('Relatório PDF baixado com sucesso!');
    } catch {
      toast.error('Erro ao exportar PDF.');
    }
  };

  const copiarTexto = async () => {
    if (!activeQuote) {
      toast.error('Abra uma cotação para copiar o texto de e-mail.');
      return;
    }
    const { ok } = await copiarTextoEmail(activeQuote, cfg);
    ok ? toast.success('Texto copiado!') : toast.error('Erro ao copiar o texto.');
  };

  const copiarPend = async () => {
    const r = await copiarPendencias(cotResp?.data || [], ctrlResp?.data || [], cfg);
    if (r.vazio) toast.info('Nenhuma pendência encontrada.');
    else r.ok ? toast.success('Resumo de pendências copiado!') : toast.error('Erro ao copiar pendências.');
  };

  const relVencidos = () => {
    const r = relatorioVencidos(cotResp?.data || [], cfg);
    if (r.vazio) toast.info('Nenhum item vencido.');
    else if (r.popupBloqueado) toast.error('Pop-up bloqueado. Permita pop-ups para gerar o relatório.');
    else toast.success('Relatório de vencidos gerado.');
  };

  const acaoExport = (fn) => () => {
    setMenuExport(false);
    fn();
  };

  // Perfil "cliente": header minimalista — apenas a logo.
  const isCliente = usuario?.perfil === 'cliente';

  return (
    <header className="sticky top-0 z-40 no-print bg-[#0B192C] text-white border-b border-[#1E2E46]/40 py-3.5 px-6 shrink-0 shadow-md relative">
      <div className="w-full flex flex-col md:flex-row items-center justify-between gap-4 relative">
        <div className="flex items-center gap-4 shrink-0">
          <div className={`flex items-center shrink-0 ${isCliente ? 'h-12 md:h-14' : 'h-8 md:h-10'}`}>
            <img
              src="/logo1.png"
              alt="Logo"
              className="max-h-full w-auto object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          {!isCliente && (
            <button
              onClick={() => router.push('/cotacoes')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition border cursor-pointer bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 border-[#2E3F59]/80"
              title="Ver lista de cotações"
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Histórico</span>
            </button>
          )}
        </div>

        {/* Cliente: única ação disponível — sair (apenas ícone, canto superior direito). */}
        {isCliente && (
          <button
            onClick={logout}
            className="absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center w-10 h-10 rounded-lg text-slate-300 hover:text-white hover:bg-[#1E2E46] transition cursor-pointer shrink-0"
            title="Sair"
            aria-label="Sair"
          >
            <LogOut className="w-5 h-5" />
          </button>
        )}

        {/* Botões centrais de criação */}
        {!isCliente && (
        <div className="md:absolute md:left-1/2 md:-translate-x-1/2 md:top-1/2 md:-translate-y-1/2 z-10 my-2 md:my-0 flex items-center gap-2">
          {hasPermission('cotacoes:criar') && (
            <button
              onClick={() => setNovoQuadroAberto(true)}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 border border-[#2E3F59]/80 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              title="Criar cotação"
            >
              <PlusSquare className="w-3.5 h-3.5" />
              <span>Cotação</span>
            </button>
          )}
          {podeControles && hasPermission('controles:criar') && (
            <button
              onClick={() => setNovoControleAberto(true)}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 border border-[#2E3F59]/80 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              title="Criar controle"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Controle</span>
            </button>
          )}
        </div>
        )}

        {!isCliente && (
        <div className="flex flex-wrap items-center gap-2">
          {/* Menu de Exportação */}
          <div className="relative">
            <button
              onClick={() => setMenuExport((v) => !v)}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 border border-[#2E3F59]/80 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer"
              title="Opções de Exportação"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <AnimatePresence>
              {menuExport && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuExport(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-1.5 w-52 bg-[#0B192C] border border-[#1E2E46]/80 rounded-lg shadow-xl py-1.5 z-50 text-left"
                  >
                    <button
                      onClick={acaoExport(baixarPNG)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Baixar PNG</span>
                    </button>
                    <button
                      onClick={acaoExport(baixarPDF)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                    >
                      <Printer className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Baixar PDF</span>
                    </button>
                    <button
                      onClick={acaoExport(copiarTexto)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Copiar Texto</span>
                    </button>
                    <button
                      onClick={acaoExport(copiarPend)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Copiar Pendências</span>
                    </button>
                    <button
                      onClick={acaoExport(relVencidos)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                    >
                      <Calendar className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      <span>Relatório de Vencidos</span>
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Sino de notificações */}
          <div className="relative">
            <button
              onClick={() => setMenuNotif((v) => !v)}
              className="relative flex items-center justify-center bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 p-2 rounded-lg transition border border-[#2E3F59]/80 cursor-pointer"
              title="Notificações de Prazos"
            >
              <Bell className="w-3.5 h-3.5" />
              {notificacoes.length > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-bold text-white border border-zinc-950">
                  {notificacoes.length}
                </span>
              )}
            </button>

            <AnimatePresence>
              {menuNotif && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuNotif(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="fixed left-3 right-3 top-16 w-auto sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-1.5 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-xl py-2 z-50 text-left max-h-[70vh] sm:max-h-[420px] flex flex-col"
                  >
                    <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">Painel de Pendências</span>
                      <span className="text-[10px] bg-slate-100 text-slate-600 font-mono px-1.5 py-0.5 rounded font-bold">
                        {notificacoes.length} {notificacoes.length === 1 ? 'item' : 'itens'}
                      </span>
                    </div>
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 max-h-[350px]">
                      {notificacoes.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          Nenhum item vencido ou vencendo hoje! 🎉
                        </div>
                      ) : (
                        notificacoes.map((item) => {
                          const atrasado = item.remDays < 0;
                          return (
                            <button
                              key={`${item.tipo}-${item.id}`}
                              onClick={() => {
                                setMenuNotif(false);
                                router.push(`/${item.tipo === 'control' ? 'controles' : 'cotacoes'}/${item.id}`);
                              }}
                              className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition flex items-start gap-2.5"
                            >
                              <span
                                className={`mt-0.5 w-2 h-2 rounded-full shrink-0 ${atrasado ? 'bg-rose-500' : 'bg-amber-500'}`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-mono text-slate-500">{item.number}</span>
                                  <span
                                    className={`text-[10px] font-bold ${atrasado ? 'text-rose-600' : 'text-amber-600'}`}
                                  >
                                    {atrasado ? `Atrasado ${Math.abs(item.remDays)}d` : 'Vence Hoje'}
                                  </span>
                                </div>
                                <p className="text-xs font-medium text-slate-800 truncate">{item.title || 'Sem título'}</p>
                                <p className="text-[10px] text-slate-400">{formatDateBR(item.date)}</p>
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* Menu do usuário */}
          <div className="relative">
            <button
              onClick={() => setMenuUsuario((v) => !v)}
              className="flex items-center gap-2 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 px-3 py-2 rounded-lg transition border border-[#2E3F59]/80 cursor-pointer"
            >
              <div className="w-6 h-6 rounded-full bg-[#2E3F59] flex items-center justify-center text-[11px] font-bold uppercase">
                {nome.charAt(0)}
              </div>
              <span className="text-xs font-medium max-w-[140px] truncate hidden sm:inline">{nome}</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            <AnimatePresence>
              {menuUsuario && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuUsuario(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-1.5 w-52 bg-[#0B192C] border border-[#1E2E46]/80 rounded-lg shadow-xl py-1.5 z-50 text-left"
                  >
                    <div className="px-3 py-2 border-b border-[#1E2E46]/50">
                      <p className="text-xs font-semibold text-white truncate">{nome}</p>
                      <p className="text-[10px] text-slate-400 truncate">{usuario?.email}</p>
                    </div>
                    {podeConfiguracoes && (
                      <button
                        onClick={() => {
                          setMenuUsuario(false);
                          router.push('/configuracoes');
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer"
                      >
                        <Settings className="w-3.5 h-3.5" /> Configurações
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setMenuUsuario(false);
                        router.push('/dashboard');
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
                    </button>
                    {podeConfiguracoes && (
                      <button
                        onClick={() => {
                          setMenuUsuario(false);
                          router.push('/configuracoes/usuarios');
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                      >
                        <Users className="w-3.5 h-3.5" /> Usuários
                      </button>
                    )}
                    <button
                      onClick={logout}
                      className="w-full text-left px-3 py-2 text-xs text-rose-300 hover:bg-[#1E2E46]/80 flex items-center gap-2 transition cursor-pointer border-t border-[#1E2E46]/30"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sair
                    </button>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </div>
        )}
      </div>

      <AnimatePresence>
        {novoQuadroAberto && <NovoQuadroModal onClose={() => setNovoQuadroAberto(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {novoControleAberto && <NovoControleModal onClose={() => setNovoControleAberto(false)} />}
      </AnimatePresence>
    </header>
  );
}
