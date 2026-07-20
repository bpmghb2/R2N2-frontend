'use client';

import { useState } from 'react';
import {
  ClipboardList,
  User,
  Calendar,
  Clock,
  Plus,
  History,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Settings2,
  Info,
  PlusCircle,
  CheckCircle2,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { controlesService } from '@/services/controlesService';
import { configuracoesService } from '@/services/configuracoesService';
import { useAuth } from '@/context/AuthContext';
import { usePermissions } from '@/context/PermissionContext';
import { copyToClipboard, getHistoryUserFromEmail } from '@/utils/formatters';
import { getRemainingDays, getAdjustedDateForUnfreeze } from '@/utils/prazo';

export default function ControleEditor({ controle }) {
  const qc = useQueryClient();
  const { usuario } = useAuth();

  // Estado de edição local a partir da prop.
  const [activeControl, setActiveControl] = useState(controle);
  const [newLogMessage, setNewLogMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [collapsedSections, setCollapsedSections] = useState({
    dadosGerais: false,
    novaOcorrencia: false,
    historico: false,
  });

  // Configurações reais (prazo de contratos / template de cobrança) e permissão de escrita.
  const { hasPermission } = usePermissions();
  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const cfgData = cfgResp?.data || {};
  const configSettings = {
    prazoContratos: cfgData.prazo_contratos ?? 5,
    warningTextTemplate: cfgData.warning_text_template || '',
  };
  // Perfil sem permissão de edição em controles → somente leitura.
  const isReadOnly = !hasPermission('controles:editar');

  const getHistoryUser = () => getHistoryUserFromEmail(usuario?.email);

  // Persistência de campos (título, responsável, data, tipo, histórico).
  const salvar = useMutation({
    mutationFn: (payload) => controlesService.atualizar(activeControl.id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['controles'] }),
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao salvar o controle'),
  });

  // Persistência de mudança de status.
  const mudarStatus = useMutation({
    mutationFn: (payload) => controlesService.alterarStatus(activeControl.id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['controles'] }),
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao alterar status'),
  });

  const limit = configSettings?.prazoContratos ?? 5;
  const remDays = activeControl.status === 'Pendência Fornecedor' && activeControl.frozenRemainingDays !== undefined
    ? activeControl.frozenRemainingDays
    : activeControl.status === 'Rascunho'
    ? null
    : getRemainingDays(activeControl.date, limit);

  const isOverdue = remDays !== null && remDays < 0;

  // STUB: reiniciar contador depende de lógica do backend; feedback via toast.
  const handleResetTimer = () => {
    toast.error('Reiniciar contador ainda não disponível.');
  };

  // Toggle sections
  const toggleSection = (section) => {
    setCollapsedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const isAllCollapsed = Object.values(collapsedSections).every(v => v === true);

  const toggleAllSections = () => {
    const targetState = !isAllCollapsed;
    setCollapsedSections({
      dadosGerais: targetState,
      novaOcorrencia: targetState,
      historico: targetState,
    });
  };

  // Atualiza o controle localmente.
  const updateActiveControl = (control) => {
    setActiveControl(control);
  };

  // Handler for text input fields
  const handleFieldChange = (field, value) => {
    updateActiveControl({
      ...activeControl,
      [field]: value
    });
  };

  // Persiste os campos gerais editáveis (chamado no blur).
  const persistFields = (control) => {
    salvar.mutate({
      title: control.title,
      filledBy: control.filledBy,
      date: control.date,
      fillType: control.fillType,
    });
  };

  // Add new manual history/audit entry
  const handleAddHistoryEntry = (e) => {
    e.preventDefault();
    if (!newLogMessage.trim()) return;

    const newEntry = {
      id: `cont-hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      user: getHistoryUser(),
      message: newLogMessage.trim(),
      type: 'general'
    };

    const nextHistory = [newEntry, ...(activeControl.history || [])];

    updateActiveControl({
      ...activeControl,
      history: nextHistory
    });

    salvar.mutate({ history: nextHistory });

    setNewLogMessage('');
  };

  // Change status of the control demand
  const handleStatusChange = (newStatus) => {
    const oldStatus = activeControl.status;
    if (oldStatus === newStatus) return;

    let updatedControl = { ...activeControl, status: newStatus };

    // Handle timer freeze (Pendência Fornecedor)
    if (newStatus === 'Pendência Fornecedor') {
      const currentLimit = configSettings?.prazoContratos ?? 5;
      const calculatedRemDays = getRemainingDays(activeControl.date, currentLimit);
      updatedControl.frozenAt = new Date().toISOString();
      updatedControl.frozenRemainingDays = calculatedRemDays;
    }
    // Handle timer unfreeze/resume (transition from Pendência Fornecedor to Pendente)
    else if (oldStatus === 'Pendência Fornecedor' && newStatus === 'Pendente') {
      const currentLimit = configSettings?.prazoContratos ?? 5;

      const newCreatedAt = activeControl.frozenRemainingDays !== undefined
        ? getAdjustedDateForUnfreeze(activeControl.frozenRemainingDays, currentLimit, 'iso')
        : (activeControl.createdAt || new Date().toISOString());

      updatedControl.createdAt = newCreatedAt;

      if (activeControl.date && activeControl.frozenRemainingDays !== undefined) {
        const newDateStr = getAdjustedDateForUnfreeze(activeControl.frozenRemainingDays, currentLimit, 'yyyy-mm-dd');
        updatedControl.date = newDateStr;
      }

      updatedControl.frozenAt = undefined;
      updatedControl.frozenRemainingDays = undefined;
    }
    // Handle transition from Rascunho to Pendente: start timer now!
    else if (oldStatus === 'Rascunho' && newStatus === 'Pendente') {
      updatedControl.createdAt = new Date().toISOString();
      const todayLocal = new Date();
      const tzOffset = todayLocal.getTimezoneOffset();
      const localDate = new Date(todayLocal.getTime() - (tzOffset * 60 * 1000)).toISOString().split('T')[0];
      updatedControl.date = localDate;
    }
    // Handle any other transitions to/from non-freezing status
    else {
      updatedControl.frozenAt = undefined;
      updatedControl.frozenRemainingDays = undefined;
    }

    // Build automated log entry for status change
    const statusEntry = {
      id: `cont-hist-${Date.now()}-status`,
      timestamp: new Date().toISOString(),
      user: getHistoryUser(),
      message: `Status alterado de "${oldStatus}" para "${newStatus}".`,
      type: 'status_change'
    };

    updatedControl.history = [statusEntry, ...(activeControl.history || [])];

    updateActiveControl(updatedControl);
    mudarStatus.mutate({ status: newStatus });
  };

  // Helper to compile warning template
  const getFormattedWarningText = () => {
    const template = configSettings?.warningTextTemplate || `Prezados,

Ainda aguardamos o retorno sobre {{TIPO_PREENCHIMENTO}}, enviada dia {{DATA_REGISTRO}}, sendo que temos atualmente {{DIAS_RESTANTES}} para o retorno com base nos termos contratuais.

Qualquer dúvida, estou à disposição.`;

    let formattedDate = '';
    if (activeControl.date) {
      try {
        const parts = activeControl.date.split('-');
        if (parts.length === 3) {
          formattedDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        } else {
          formattedDate = activeControl.date;
        }
      } catch (e) {
        formattedDate = activeControl.date;
      }
    } else {
      formattedDate = '(Sem Data)';
    }

    const fillTypeStr = activeControl.fillType || 'Tipo de Preenchimento';

    let remDaysText = '';
    if (activeControl.status === 'Concluído') {
      remDaysText = '0 dias';
    } else if (activeControl.status === 'Rascunho') {
      remDaysText = 'tempo suspenso (rascunho)';
    } else if (remDays === null) {
      remDaysText = 'tempo suspenso';
    } else {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + remDays);
      const dayStr = String(targetDate.getDate()).padStart(2, '0');
      const monthStr = String(targetDate.getMonth() + 1).padStart(2, '0');
      const yearStr = targetDate.getFullYear();
      const formattedFutureDate = `${dayStr}/${monthStr}/${yearStr}`;

      if (remDays < 0) {
        remDaysText = `atraso de ${Math.abs(remDays)} dias (${formattedFutureDate})`;
      } else if (remDays === 0) {
        remDaysText = `0 dias (hoje, ${formattedFutureDate})`;
      } else {
        remDaysText = `${remDays} ${remDays === 1 ? 'dia' : 'dias'} (${formattedFutureDate})`;
      }
    }

    return template
      .replace(/\{\{TIPO_PREENCHIMENTO\}\}/g, fillTypeStr)
      .replace(/TAG TIPO DE PREENCHIMENTO/g, fillTypeStr)
      .replace(/\{\{DATA_REGISTRO\}\}/g, formattedDate)
      .replace(/TAG DATA REGISTRO/g, formattedDate)
      .replace(/\{\{DIAS_RESTANTES\}\}/g, remDaysText)
      .replace(/TAG Prazos/g, remDaysText)
      .replace(/TAG Dias Restantes/g, remDaysText);
  };

  // Action: Copy warning/reminder text
  const handleCopyWarningText = () => {
    const text = getFormattedWarningText();
    copyToClipboard(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <section className="no-print bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col relative overflow-visible">
      {/* Sticky Header and Quick Actions Container */}
      <div className="sticky top-0 z-30 bg-[#0B192C] rounded-t-xl shadow-sm">
        {/* Header: Painel de Preenchimento do Controle */}
        <div className="bg-[#0B192C] px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-t-xl border-b border-[#1E2E46]/40">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            Painel de Preenchimento do Controle
            {activeControl.status === 'Concluído' && (
              <span className="bg-emerald-800 text-white px-2 py-0.5 rounded text-[10px] uppercase font-black">Concluído</span>
            )}
          </h2>

          <div className="flex items-center gap-3">
            <button
              onClick={toggleAllSections}
              className="flex items-center gap-1 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] text-xs font-bold transition cursor-pointer"
              title={isAllCollapsed ? "Expandir Todas as Sessões" : "Recolher Todas as Sessões"}
            >
              {isAllCollapsed ? "Expandir Tudo" : "Recolher Tudo"}
            </button>

            <div className="flex items-center gap-2 bg-[#1E2E46]/80 px-3 py-1.5 rounded-lg border border-[#2E3F59]/80">
              <span className="text-[10px] uppercase text-zinc-300 font-bold">Prazo:</span>
              <span className={`text-xs font-mono font-bold ${
                activeControl.status === 'Rascunho'
                  ? 'text-zinc-300'
                  : activeControl.status === 'Concluído'
                  ? 'text-emerald-400'
                  : isOverdue
                    ? 'text-rose-400'
                    : 'text-emerald-400'
              }`}>
                {activeControl.status === 'Concluído'
                  ? 'Concluído'
                  : activeControl.status === 'Cancelado'
                  ? 'Cancelado'
                  : activeControl.status === 'Rascunho'
                  ? 'Rascunho (Timer Suspenso)'
                  : activeControl.status === 'Pendência Fornecedor'
                  ? `Pausado (${remDays} ${remDays === 1 ? 'dia restante' : 'dias restantes'})`
                  : isOverdue
                  ? `${Math.abs(remDays)} dias atrasado`
                  : `${remDays} dias restantes`}
              </span>
              {activeControl.status !== 'Rascunho' && handleResetTimer && (
                <button
                  onClick={handleResetTimer}
                  disabled={isReadOnly}
                  className="ml-2 text-zinc-300 hover:text-white transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  title={isReadOnly ? "Acesso negado: Usuário de visualização" : "Reiniciar Contador"}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* DETAILS BAR */}
        <div className="bg-[#0B192C] px-5 py-3 flex flex-row items-center justify-between gap-4 text-xs border-b border-[#1E2E46]/30">
          <div className="flex items-center gap-2 overflow-hidden">
            <ClipboardList className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="font-mono text-[10px] uppercase font-bold text-slate-400 shrink-0">CONTROLE:</span>
            <span className="bg-[#1E2E46]/80 text-zinc-200 font-mono text-[10px] font-bold px-2 py-0.5 rounded border border-[#2E3F59]/80 shrink-0">
              Nº {activeControl.number}
            </span>
            <span className="text-slate-200 font-semibold truncate max-w-[150px] sm:max-w-xs md:max-w-md">
              {activeControl.title || 'Demanda sem título'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Copy Warning Button moved to the left of the status badge */}
            <button
              type="button"
              onClick={handleCopyWarningText}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-bold uppercase border transition cursor-pointer shrink-0 ${
                copied
                  ? 'bg-emerald-950/60 text-emerald-400 border-emerald-900/60'
                  : 'bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-200 hover:text-white border-[#2E3F59]/80'
              }`}
              title="Copiar Advertência Personalizada"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copiar Cobrança</span>
                </>
              )}
            </button>

            {activeControl.status === 'Rascunho' ? (
              <span className="bg-[#1E2E46]/80 text-slate-400 text-[9px] px-1.5 py-0.5 rounded uppercase font-bold border border-[#2E3F59]/80">Rascunho</span>
            ) : activeControl.status === 'Pendência Fornecedor' ? (
              <span className="bg-sky-950/50 text-sky-400 text-[9px] px-1.5 py-0.5 rounded uppercase font-bold border border-sky-900/50">Pendência Fornecedor</span>
            ) : activeControl.status === 'Concluído' ? (
              <span className="bg-emerald-950/50 text-emerald-400 text-[9px] px-1.5 py-0.5 rounded uppercase font-bold border border-emerald-900/50">Concluído</span>
            ) : isOverdue ? (
              <span className="bg-rose-950/50 text-rose-400 text-[9px] px-1.5 py-0.5 rounded uppercase font-bold border border-rose-900/50">Atrasado</span>
            ) : (
              <span className="bg-emerald-950/50 text-emerald-400 text-[9px] px-1.5 py-0.5 rounded uppercase font-bold border border-emerald-900/50">No Prazo</span>
            )}
          </div>
        </div>
      </div>

      {/* Form Content Wrapper */}
      <div className="p-6 max-h-[650px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-slate-100 space-y-6">
        <fieldset disabled={isReadOnly} className="space-y-6 block w-full">

          {/* SECTION 1: DADOS GERAIS */}
          <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
            <div
              onClick={() => toggleSection('dadosGerais')}
              className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
            >
              <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <ClipboardList className="w-4 h-4 text-slate-500" />
                1. Dados Gerais do Controle
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                  {collapsedSections.dadosGerais ? "Expandir" : "Recolher"}
                </span>
                {collapsedSections.dadosGerais ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                )}
              </div>
            </div>

            {!collapsedSections.dadosGerais && (
              <div className="p-4 bg-white space-y-4 text-xs">
                {/* Título */}
                <div>
                  <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Título da Demanda</label>
                  <input
                    type="text"
                    value={activeControl.title}
                    onChange={(e) => handleFieldChange('title', e.target.value)}
                    onBlur={() => persistFields(activeControl)}
                    disabled={isReadOnly}
                    placeholder="Ex: Assinatura do Contrato de Instalações Elétricas"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800 disabled:opacity-70"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Responsável */}
                  <div>
                    <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Responsável pelo preenchimento</label>
                    <div className="relative">
                      <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={activeControl.filledBy}
                        onChange={(e) => handleFieldChange('filledBy', e.target.value)}
                        onBlur={() => persistFields(activeControl)}
                        disabled={isReadOnly}
                        placeholder="Nome do responsável"
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800 disabled:opacity-70"
                      />
                    </div>
                  </div>

                  {/* Data de Registro */}
                  <div>
                    <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Data de Registro</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="date"
                        value={activeControl.date}
                        onChange={(e) => handleFieldChange('date', e.target.value)}
                        onBlur={() => persistFields(activeControl)}
                        disabled={isReadOnly}
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800 disabled:opacity-70"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Tipo de Preenchimento */}
                  <div>
                    <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Tipo de Preenchimento</label>
                    <select
                      value={activeControl.fillType || ''}
                      onChange={(e) => { handleFieldChange('fillType', e.target.value); salvar.mutate({ fillType: e.target.value }); }}
                      disabled={isReadOnly}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-850 disabled:opacity-70"
                    >
                      <option value="">Selecione um tipo de preenchimento...</option>
                      <option value="Assinatura de contrato">Assinatura de contrato</option>
                      <option value="Revisão de contrato">Revisão de contrato</option>
                      <option value="Decisão">Decisão</option>
                      <option value="Retorno">Retorno</option>
                    </select>
                  </div>

                  {/* Status Interno */}
                  <div>
                    <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Status Interno</label>
                    <div className="flex flex-wrap gap-2">
                      {['Rascunho', 'Pendente', 'Pendência Fornecedor', 'Concluído'].map((st) => {
                        const isSelected = activeControl.status === st;
                        let btnStyle = "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100";

                        if (isSelected) {
                          if (st === 'Concluído') btnStyle = "bg-emerald-600 text-white border-emerald-600 font-bold";
                          else if (st === 'Pendência Fornecedor') btnStyle = "bg-sky-600 text-white border-sky-600 font-bold";
                          else if (st === 'Rascunho') btnStyle = "bg-slate-500 text-white border-slate-500 font-bold";
                          else btnStyle = "bg-slate-800 text-white border-slate-800 font-bold";
                        }

                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => handleStatusChange(st)}
                            className={`px-3 py-1.5 rounded-lg text-[10.5px] font-bold uppercase border cursor-pointer transition duration-150 ${btnStyle} disabled:opacity-50 disabled:cursor-not-allowed`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* SECTION 2: NOVA OCORRÊNCIA */}
          <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
            <div
              onClick={() => toggleSection('novaOcorrencia')}
              className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
            >
              <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <Plus className="w-4 h-4 text-slate-500" />
                2. Registrar Nova Ação ou Observação
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                  {collapsedSections.novaOcorrencia ? "Expandir" : "Recolher"}
                </span>
                {collapsedSections.novaOcorrencia ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                )}
              </div>
            </div>

            {!collapsedSections.novaOcorrencia && (
              <div className="p-4 bg-white text-xs space-y-4">
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Escreva abaixo atualizações de status, reuniões ocorridas, pendências específicas resolvidas ou ações tomadas. O registro será gravado com seu e-mail e carimbo de data/hora.
                </p>

                <form onSubmit={handleAddHistoryEntry} className="space-y-3">
                  <textarea
                    value={newLogMessage}
                    disabled={isReadOnly}
                    onChange={(e) => setNewLogMessage(e.target.value)}
                    placeholder={isReadOnly ? "Apenas visualização." : "Insira notas de andamento ou observações..."}
                    rows={3}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800 resize-none disabled:opacity-70"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isReadOnly || !newLogMessage.trim()}
                      className="flex items-center gap-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:bg-zinc-200 text-white disabled:text-zinc-400 px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Gravar Ocorrência</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>

          {/* SECTION 3: HISTÓRICO E AUDITORIA */}
          <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
            <div
              onClick={() => toggleSection('historico')}
              className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
            >
              <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <History className="w-4 h-4 text-slate-500" />
                3. Histórico & Auditoria do Controle
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                  {collapsedSections.historico ? "Expandir" : "Recolher"}
                </span>
                {collapsedSections.historico ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                )}
              </div>
            </div>

            {!collapsedSections.historico && (
              <div className="p-4 bg-white text-xs">
                {(!activeControl.history || activeControl.history.length === 0) ? (
                  <div className="text-center py-8 text-slate-400 italic">
                    Nenhum registro de histórico encontrado.
                  </div>
                ) : (
                  <div className="relative pl-8 border-l-2 border-slate-100 space-y-5 py-2 ml-2">
                    {activeControl.history.map((entry, index) => {
                      const formattedDate = new Date(entry.timestamp).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      });

                      let typeLabel = 'Modificação';
                      let typeClass = 'bg-slate-50 text-slate-700 border-slate-200';
                      let IconComponent = History;
                      let iconColor = 'text-slate-500';
                      let iconBgClass = 'bg-slate-50 border-slate-200';
                      let borderStripe = 'border-l-4 border-l-slate-400';

                      if (entry.type === 'creation') {
                        typeLabel = 'Criação';
                        typeClass = 'bg-blue-50 text-blue-800 border-blue-200';
                        IconComponent = PlusCircle;
                        iconColor = 'text-blue-600';
                        iconBgClass = 'bg-blue-50 border-blue-200';
                        borderStripe = 'border-l-4 border-l-blue-500';
                      } else if (entry.type === 'status_change') {
                        typeLabel = 'Status';
                        typeClass = 'bg-amber-50 text-amber-800 border-amber-200';
                        IconComponent = RefreshCw;
                        iconColor = 'text-amber-600';
                        iconBgClass = 'bg-amber-50 border-amber-200';
                        borderStripe = 'border-l-4 border-l-amber-500';
                      } else if (entry.type === 'general') {
                        typeLabel = 'Observação';
                        typeClass = 'bg-purple-50 text-purple-800 border-purple-200';
                        IconComponent = Info;
                        iconColor = 'text-purple-600';
                        iconBgClass = 'bg-purple-50 border-purple-200';
                        borderStripe = 'border-l-4 border-l-purple-500';
                      }

                      return (
                        <div key={entry.id || index} className="relative">
                          {/* Bullet dot with dynamic icon */}
                          <div className={`absolute -left-[43px] top-3.5 w-6 h-6 rounded-full flex items-center justify-center bg-white border shadow-xs ring-4 ring-white ${iconBgClass}`}>
                            <IconComponent className={`w-3.5 h-3.5 ${iconColor}`} />
                          </div>

                          {/* Real Physical-looking Card */}
                          <div className={`ml-1 bg-white rounded-xl border border-slate-200/90 shadow-xs hover:shadow-sm hover:border-slate-300 transition duration-200 overflow-hidden ${borderStripe} flex flex-col`}>
                            {/* Card Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/40 px-4 py-2 border-b border-slate-100">
                              <div className="flex items-center gap-2">
                                <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold tracking-wider uppercase border ${typeClass}`}>
                                  {typeLabel}
                                </span>
                                {entry.user && entry.user !== 'rnadministrador@system.local' && entry.user !== 'Sistema' && (
                                  <div className="flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                                    <span>{entry.user}</span>
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1 text-[10px] text-slate-400 font-mono">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                <span>{formattedDate}</span>
                              </div>
                            </div>

                            {/* Card Body */}
                            <div className="p-3.5">
                              <p className="text-slate-700 font-medium leading-relaxed whitespace-pre-line text-xs">
                                {entry.message}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>

        </fieldset>
      </div>
    </section>
  );
}
