'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Save,
  LayoutGrid,
  FileEdit,
  Info,
  Users,
  Calendar,
  FolderLock,
  Database,
  Download,
  Upload,
  Loader2,
  KeyRound,
  Lock,
  AlertTriangle,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { configuracoesService } from '@/services/configuracoesService';
import { importacaoService } from '@/services/importacaoService';
import { useAuth } from '@/context/AuthContext';
import ApiKeySection from './components/ApiKeySection';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

// -------------------------------------------------------------------
// Mapeamento snake_case (backend) <-> camelCase (form/JSX do original)
// -------------------------------------------------------------------
const fromApi = (d = {}) => ({
  clientIdentification: d.client_identification || '',
  corporateIdentity: d.corporate_identity || '',
  controlNumberingPrefix: d.control_numbering_prefix || '',
  defaultProjectName: d.default_project_name || '',
  prazoCompras: d.prazo_compras,
  prazoContratos: d.prazo_contratos,
  alcadaGerenciadoraMaxValor: d.alcada_gerenciadora_max_valor,
  hideTotalCostsChart: d.hide_total_costs_chart || false,
  sortByCheapest: d.sort_by_cheapest || false,
  dashboardExportFilename: d.dashboard_export_filename || '',
  purchaseOrderFilename: d.purchase_order_filename || '',
  supplierInfoText1: d.supplier_info_text_1 || '',
  supplierInfoText2: d.supplier_info_text_2 || '',
  cno: d.cno || '',
  controlAccessEmails: d.control_access_emails || '',
  pendingAccessEmails: d.pending_access_emails || '',
  warningTextTemplate: d.warning_text_template || '',
  emailTemplate: d.email_template || '',
  logoUrl: d.logo_url || '',
  logoHeight: d.logo_height
});

const toApi = (c = {}) => ({
  client_identification: c.clientIdentification || '',
  corporate_identity: c.corporateIdentity || '',
  control_numbering_prefix: c.controlNumberingPrefix || '',
  default_project_name: c.defaultProjectName || '',
  prazo_compras: c.prazoCompras,
  prazo_contratos: c.prazoContratos,
  alcada_gerenciadora_max_valor: c.alcadaGerenciadoraMaxValor,
  hide_total_costs_chart: c.hideTotalCostsChart || false,
  sort_by_cheapest: c.sortByCheapest || false,
  dashboard_export_filename: c.dashboardExportFilename || '',
  purchase_order_filename: c.purchaseOrderFilename || '',
  supplier_info_text_1: c.supplierInfoText1 || '',
  supplier_info_text_2: c.supplierInfoText2 || '',
  cno: c.cno || '',
  control_access_emails: c.controlAccessEmails || '',
  pending_access_emails: c.pendingAccessEmails || '',
  warning_text_template: c.warningTextTemplate || '',
  email_template: c.emailTemplate || '',
  logo_url: c.logoUrl || '',
  logo_height: c.logoHeight
});

export default function ConfiguracoesPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { usuario } = useAuth();

  const [localConfig, setLocalConfig] = React.useState(null);
  const [activeSettingsTab, setActiveSettingsTab] = React.useState('geral');

  // Modal de confirmação da Importação Completa (substituição do banco).
  const [importModal, setImportModal] = React.useState(null); // { backup, qtdCot, qtdCtrl } | null
  const [definirSenha, setDefinirSenha] = React.useState(true);
  const [novaSenha, setNovaSenha] = React.useState('');

  // Dados operacionais (cotações/controles) não estão disponíveis nesta página.
  // Stubs vazios apenas para preservar o layout da aba "Banco de Dados".
  const quotations = [];
  const controls = [];

  const { data, isLoading } = useQuery({
    queryKey: ['configuracoes'],
    queryFn: () => configuracoesService.obter()
  });

  React.useEffect(() => {
    if (data?.data) setLocalConfig(fromApi(data.data));
  }, [data]);

  const salvar = useMutation({
    mutationFn: (payload) => configuracoesService.atualizar(payload),
    onSuccess: () => {
      toast.success('Configurações salvas');
      qc.invalidateQueries({ queryKey: ['configuracoes'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao salvar')
  });

  // ----------------- Importação Completa (JSON) -----------------
  const fileInputRef = React.useRef(null);

  const importar = useMutation({
    mutationFn: (payload) => importacaoService.importar(payload),
    onSuccess: (res) => {
      const r = res?.data || {};
      const c = r.cotacoes || {};
      const ct = r.controles || {};
      const u = r.usuarios || {};
      const substituiu = r.modo === 'substituir';
      const acesso = r.acessoMantido
        ? ` Sua senha (${r.acessoMantido.email}) foi aplicada no novo banco.`
        : '';
      toast.success(
        `${substituiu ? 'Banco substituído pelo backup' : 'Importação concluída'}: ` +
          `${c.criadas ?? 0} cotação(ões), ${ct.criados ?? 0} controle(s), ${u.criados ?? 0} usuário(s). Config aplicada.${acesso}`,
        { duration: 9000 }
      );
      qc.invalidateQueries({ queryKey: ['configuracoes'] });
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
      qc.invalidateQueries({ queryKey: ['controles'] });
      qc.invalidateQueries({ queryKey: ['usuarios'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Falha ao importar o backup.'),
  });

  if (isLoading || !localConfig) {
    return <LoadingSpinner label="Carregando configurações..." className="py-20" />;
  }

  const handleSave = () => {
    salvar.mutate(toApi(localConfig));
  };

  const handleExportAll = () => {
    try {
      const exportData = {
        exportedAt: new Date().toISOString(),
        database: {
          main: {
            quotations: quotations
          },
          controles: {
            controles: controls
          }
        },
        settings: {
          global: localConfig
        }
      };

      const dataStr = JSON.stringify(exportData, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

      const exportFileDefaultName = `backup_completo_${new Date().toISOString().slice(0, 10)}.json`;

      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (err) {
      console.error('Erro ao exportar dados:', err);
      toast.error('Falha ao gerar arquivo de exportação.');
    }
  };

  const handleExportDocument = (collectionName) => {
    try {
      let exportData = {};

      if (collectionName === 'database') {
        exportData = {
          collection: 'database',
          exportedAt: new Date().toISOString(),
          documents: {
            main: {
              quotations: quotations
            },
            controles: {
              controles: controls
            }
          }
        };
      } else {
        exportData = {
          collection: 'settings',
          exportedAt: new Date().toISOString(),
          documents: {
            global: localConfig
          }
        };
      }

      const dataStr = JSON.stringify(exportData, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

      const exportFileDefaultName = `backup_colecao_${collectionName}_${new Date().toISOString().slice(0, 10)}.json`;

      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (err) {
      console.error('Erro ao exportar dados:', err);
      toast.error('Falha ao gerar arquivo de exportação.');
    }
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const backup = JSON.parse(reader.result);
        if (!backup || (!backup.database && !backup.settings)) {
          toast.error('JSON inválido: esperado um backup com "database" e/ou "settings".');
          return;
        }
        // Abre o modal de confirmação/segurança (senha do operador no novo banco).
        setDefinirSenha(true);
        setNovaSenha('');
        setImportModal({
          backup,
          qtdCot: backup.database?.main?.quotations?.length ?? 0,
          qtdCtrl: backup.database?.controles?.controles?.length ?? 0,
        });
      } catch {
        toast.error('Não foi possível ler o arquivo: JSON inválido.');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.onerror = () => toast.error('Erro ao ler o arquivo.');
    reader.readAsText(file);
  };

  const confirmarImportacao = () => {
    if (!importModal) return;
    if (definirSenha && !novaSenha.trim()) {
      toast.error('Informe a nova senha ou desmarque a opção.');
      return;
    }
    const payload = {
      backup: importModal.backup,
      ...(definirSenha && novaSenha.trim() ? { manterSenha: novaSenha.trim() } : {}),
    };
    importar.mutate(payload);
    setImportModal(null);
    setNovaSenha('');
  };

  const tabs = [
    { id: 'geral', label: 'Geral', icon: LayoutGrid },
    { id: 'prazos', label: 'Prazos & Limites', icon: Calendar },
    { id: 'usuarios', label: 'Controle de Acesso', icon: FolderLock },
    { id: 'modelos', label: 'Modelos de Texto', icon: FileEdit },
    { id: 'informativo', label: 'Informativo p/ Fornecedores', icon: Info },
    { id: 'firebase', label: 'Banco de Dados', icon: Database }
  ];

  return (
    <div className="max-w-full md:max-w-[98vw] mx-auto w-full h-full">
      {/* Modal de confirmação da Importação Completa (substituição do banco) */}
      <AnimatePresence>
        {importModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="no-print fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs font-sans text-left"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col p-6"
            >
              <div className="flex items-start justify-between gap-3 mb-1">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-amber-100 rounded-lg text-amber-600">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <h3 className="font-display font-medium text-sm tracking-wider uppercase text-slate-950">
                    Substituir banco pelo backup
                  </h3>
                </div>
                <button
                  onClick={() => setImportModal(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 bg-slate-50 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed mb-4">
                Todas as cotações e controles atuais serão <strong className="text-slate-700">apagados</strong> e
                substituídos por <strong className="text-slate-700">{importModal.qtdCot}</strong> cotação(ões) e{' '}
                <strong className="text-slate-700">{importModal.qtdCtrl}</strong> controle(s) do arquivo. Os usuários
                também serão substituídos. Esta ação é <strong className="text-rose-600">irreversível</strong>.
              </p>

              {/* Manter acesso: senha do usuário logado no novo banco */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={definirSenha}
                    onChange={(e) => setDefinirSenha(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-slate-900 cursor-pointer"
                  />
                  <span className="text-[11px] text-slate-600 leading-relaxed">
                    Definir a senha de <strong className="text-slate-800">{usuario?.email || 'seu usuário'}</strong>{' '}
                    no banco importado (garante que você mantenha o acesso mesmo que a senha divirja no backup).
                  </span>
                </label>

                {definirSenha && (
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="password"
                      value={novaSenha}
                      onChange={(e) => setNovaSenha(e.target.value)}
                      autoFocus
                      placeholder="Nova senha para o seu usuário"
                      onKeyDown={(e) => e.key === 'Enter' && confirmarImportacao()}
                      className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 transition-all text-slate-800"
                    />
                  </div>
                )}
              </div>

              <div className="mt-5 flex justify-end gap-3">
                <button
                  onClick={() => setImportModal(null)}
                  disabled={importar.isPending}
                  className="px-4 py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer disabled:opacity-60"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmarImportacao}
                  disabled={importar.isPending || (definirSenha && !novaSenha.trim())}
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {importar.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Importando...
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" /> Substituir e Importar
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-2xl shadow-2xl w-full h-full flex flex-col overflow-hidden border border-slate-100 animate-in fade-in zoom-in-95 duration-200">

        {/* Unified undivided top bar */}
        <div className="h-[84px] px-6 border-b border-[#1E2E46]/40 flex items-center justify-between shrink-0 bg-[#0B192C]">
          <div>
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Painel Administrativo</h3>
            <h2 className="text-base font-black text-white uppercase tracking-wider mt-0.5">
              {tabs.find(t => t.id === activeSettingsTab)?.label}
            </h2>
          </div>
        </div>

        {/* Content Body Layout with Sidebar + Content */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0">

          {/* Left Sidebar Navigation */}
          <div className="w-full md:w-64 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col shrink-0">
            {/* Navigation Items */}
            <div className="flex flex-row md:flex-col overflow-x-auto md:overflow-x-visible md:p-3 gap-1 md:gap-1.5 scrollbar-none flex-1 py-2 px-4">
              {tabs.map(tab => {
                const Icon = tab.icon;
                const isActive = activeSettingsTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveSettingsTab(tab.id);
                    }}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs md:text-sm font-semibold transition-all shrink-0 cursor-pointer text-left ${
                      isActive
                        ? 'bg-[#0B192C] text-white shadow-md shadow-[#0B192C]/15 font-bold'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Content Frame */}
          <div className="flex-1 flex flex-col h-full bg-white min-h-0 relative">

          {/* Form / Scroll Content Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 min-h-0 bg-slate-50/50">

            {/* GENERAL TAB */}
            {activeSettingsTab === 'geral' && (
              <div className="space-y-4 w-full">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Identificação do Cliente</label>
                    <input
                      type="text"
                      className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      value={localConfig.clientIdentification || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, clientIdentification: e.target.value })}
                      placeholder="Identificação do Cliente"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Identidade Corporativa</label>
                    <input
                      type="text"
                      className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      value={localConfig.corporateIdentity || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, corporateIdentity: e.target.value })}
                      placeholder="Ex: 2D Gestão"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Prefixo de Numeração de Controle</label>
                    <input
                      type="text"
                      className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      value={localConfig.controlNumberingPrefix || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, controlNumberingPrefix: e.target.value })}
                      placeholder="Ex: CT-"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Nome da Obra / Projeto Padrão</label>
                    <input
                      type="text"
                      className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      value={localConfig.defaultProjectName || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, defaultProjectName: e.target.value })}
                      placeholder="Ex: Obra Residencial"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TIMELIMITS TAB */}
            {activeSettingsTab === 'prazos' && (
              <div className="space-y-4 w-full">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Prazo Compras (dias úteis)</label>
                      <input
                        type="number"
                        min="1"
                        className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                        value={localConfig.prazoCompras !== undefined ? localConfig.prazoCompras : 3}
                        onChange={(e) => setLocalConfig({ ...localConfig, prazoCompras: parseInt(e.target.value, 10) || 3 })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Prazo Serviços (dias úteis)</label>
                      <input
                        type="number"
                        min="1"
                        className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                        value={localConfig.prazoContratos !== undefined ? localConfig.prazoContratos : 5}
                        onChange={(e) => setLocalConfig({ ...localConfig, prazoContratos: parseInt(e.target.value, 10) || 5 })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Alçada Gerenciadora (Valor Máximo R$)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      value={localConfig.alcadaGerenciadoraMaxValor !== undefined ? localConfig.alcadaGerenciadoraMaxValor : 2000}
                      onChange={(e) => setLocalConfig({ ...localConfig, alcadaGerenciadoraMaxValor: parseFloat(e.target.value) || 0 })}
                    />
                    <p className="text-[10px] text-slate-500 mt-1.5 leading-snug">
                      Cotações com menor valor abaixo deste limite habilitam a opção de aprovação direta com status <strong className="text-slate-700">"Aprovado pela Gerenciadora"</strong>.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        id="hideTotalCostsChart"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                        checked={localConfig.hideTotalCostsChart || false}
                        onChange={(e) => setLocalConfig({ ...localConfig, hideTotalCostsChart: e.target.checked })}
                      />
                      <label htmlFor="hideTotalCostsChart" className="text-xs font-semibold text-slate-700 cursor-pointer select-none">
                        Ocultar Gráfico de Comparativo de Custos Totais
                      </label>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        id="sortByCheapest"
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer h-4 w-4"
                        checked={localConfig.sortByCheapest || false}
                        onChange={(e) => setLocalConfig({ ...localConfig, sortByCheapest: e.target.checked })}
                      />
                      <label htmlFor="sortByCheapest" className="text-xs font-semibold text-slate-700 cursor-pointer select-none">
                        Ordenar fornecedores do mais barato ao mais caro nos comparativos
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* USER MANAGEMENT TAB (agora é página separada) */}
            {activeSettingsTab === 'usuarios' && (
              <div className="space-y-6 w-full">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3.5 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-slate-400" />
                    <span>Controle de Acesso</span>
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed mb-4">
                    A gestão de usuários e permissões agora possui uma página dedicada. Cadastre, edite e defina os acessos de cada usuário por lá.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push('/configuracoes/usuarios')}
                    className="w-full sm:w-auto bg-[#0B192C] hover:bg-[#1E2E46] text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Users className="w-4 h-4" />
                    <span>Abrir Gestão de Usuários</span>
                  </button>
                </div>
              </div>
            )}

            {/* TEXT TEMPLATES TAB */}
            {activeSettingsTab === 'modelos' && (
              <div className="space-y-4 w-full">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Modelos de Nomes de Arquivo para Exportação</label>
                    <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600">Exportar Tela Inicial (PNG / PDF)</label>
                        <input
                          type="text"
                          className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:ring-1 focus:ring-blue-500 outline-none"
                          value={localConfig.dashboardExportFilename || ''}
                          onChange={(e) => setLocalConfig({ ...localConfig, dashboardExportFilename: e.target.value })}
                          placeholder="Ex: {{NUMERO}} - {{TITULO}} - {{DATA}}"
                        />
                        <p className="text-[9px] text-slate-450 mt-1 leading-normal">
                          Tags: <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{NUMERO}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{TITULO}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{DATA}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{CLIENTE}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{OBRA}}"}</span>
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-600">Pedido de Compras (Exportar / Imprimir)</label>
                        <input
                          type="text"
                          className="w-full mt-1 p-2 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:ring-1 focus:ring-blue-500 outline-none"
                          value={localConfig.purchaseOrderFilename || ''}
                          onChange={(e) => setLocalConfig({ ...localConfig, purchaseOrderFilename: e.target.value })}
                          placeholder="Ex: Pedido de compras - {{FORNECEDOR}} - {{NUMERO}}"
                        />
                        <p className="text-[9px] text-slate-450 mt-1 leading-normal">
                          Tags: <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{FORNECEDOR}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{NUMERO}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{OBRA}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{CLIENTE}}"}</span>, <span className="font-mono bg-slate-200 px-1 rounded text-[8px]">{"{{DATA}}"}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Texto padrão para copiar para e-mail</label>
                    <p className="text-[9px] text-slate-400 mb-2 leading-snug">
                      Tags: <span className="font-mono bg-slate-100 px-1 rounded">{"{{CODIGO_COT}}"}</span> <span className="font-mono bg-slate-100 px-1 rounded">{"{{NOME_OBRA}}"}</span> <span className="font-mono bg-slate-100 px-1 rounded">{"{{ECONOMIA_VALOR}}"}</span> <span className="font-mono bg-slate-100 px-1 rounded">{"{{ECONOMIA_PERCENTUAL}}"}</span>
                    </p>
                    <textarea
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      rows={6}
                      value={localConfig.emailTemplate || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, emailTemplate: e.target.value })}
                    />
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Texto de Advertência Padrão (Cobrança)</label>
                    <p className="text-[9px] text-slate-400 mb-2 leading-snug">
                      Tags: <span className="font-mono bg-slate-100 px-1 rounded">{"{{TIPO_PREENCHIMENTO}}"}</span> <span className="font-mono bg-slate-100 px-1 rounded">{"{{DATA_REGISTRO}}"}</span> <span className="font-mono bg-slate-100 px-1 rounded">{"{{DIAS_RESTANTES}}"}</span>
                    </p>
                    <textarea
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      rows={4}
                      value={localConfig.warningTextTemplate || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, warningTextTemplate: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SUPPLIER INFO TAB */}
            {activeSettingsTab === 'informativo' && (
              <div className="space-y-4 w-full">
                <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
                  <div className="bg-blue-50/50 border border-blue-100 p-3.5 rounded-xl text-blue-800 text-xs leading-relaxed flex gap-2">
                    <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold mb-0.5">Anexo Automático ao Imprimir Proposta</p>
                      <p>O conteúdo configurado abaixo será impresso automaticamente como uma segunda página (Informativa) ao gerar propostas para os fornecedores.</p>
                      <p className="mt-1">Escreva <code className="font-bold bg-blue-100/50 px-1 rounded font-mono">{"{{CNO}}"}</code> para que o número de CNO seja substituído dinamicamente.</p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Cadastro Nacional de Obras (CNO)</label>
                    <input
                      type="text"
                      className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                      placeholder="Ex: 51.218.00547/74"
                      value={localConfig.cno || ''}
                      onChange={(e) => setLocalConfig({ ...localConfig, cno: e.target.value })}
                    />
                  </div>

                  <div className="space-y-4 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Caixa 1: Informativo para Compras (Insumos)</label>
                      <textarea
                        className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                        rows={4}
                        placeholder="Instruções gerais de faturamento e entrega de materiais..."
                        value={localConfig.supplierInfoText1 || ''}
                        onChange={(e) => setLocalConfig({ ...localConfig, supplierInfoText1: e.target.value })}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider">Caixa 2: Informativo para Serviços / Contratos</label>
                      <textarea
                        className="w-full mt-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition"
                        rows={4}
                        placeholder="Exigências de segurança do trabalho, documentação, integrações..."
                        value={localConfig.supplierInfoText2 || ''}
                        onChange={(e) => setLocalConfig({ ...localConfig, supplierInfoText2: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* DATABASE TAB */}
            {activeSettingsTab === 'firebase' && (
              <div className="space-y-6 w-full">
                {/* Info Card explaining how many and what are the tables */}
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
                  <div className="flex items-center gap-2 text-[#0B192C] border-b border-slate-100 pb-3">
                    <Database className="w-5 h-5 text-blue-600 shrink-0" />
                    <h3 className="font-bold text-sm uppercase tracking-wider text-slate-800">Estrutura do Banco de Dados</h3>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Seu sistema está integrado a um banco de dados em nuvem. Para otimização de custos, velocidade de carregamento em tempo real e maior segurança, o banco é estruturado em <strong>2 coleções principais (tabelas)</strong> que centralizam as informações de forma limpa e compactada:
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    {/* Database Table 1 */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] uppercase font-black tracking-widest text-blue-600 font-mono">Coleção 1</span>
                          <span className="text-[10px] bg-blue-100/60 text-blue-800 font-mono font-bold px-2 py-0.5 rounded-full">database</span>
                        </div>
                        <h4 className="text-xs font-bold text-slate-800 mb-1">Dados Operacionais</h4>
                        <p className="text-[11px] text-slate-500 leading-normal mb-3">
                          Contém todos os registros operacionais divididos em dois documentos estruturados:
                        </p>
                        <ul className="text-[11px] text-slate-600 space-y-1.5 ml-4 list-disc mb-4">
                          <li>Documento <code className="font-mono bg-white px-1 py-0.5 rounded border">main</code>: Guarda todas as <strong>Cotações e Pendências de Clientes</strong> ({quotations.length} registradas).</li>
                          <li>Documento <code className="font-mono bg-white px-1 py-0.5 rounded border">controles</code>: Guarda todo o histórico do <strong>Quadro de Controle de Prazos</strong> ({controls.length} registrados).</li>
                        </ul>
                      </div>
                      <button
                        onClick={() => handleExportDocument('database')}
                        className="w-full bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs px-3 py-2.5 rounded-lg border border-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer mt-auto"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar Dados Operacionais</span>
                      </button>
                    </div>

                    {/* Database Table 2 */}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] uppercase font-black tracking-widest text-emerald-600 font-mono">Coleção 2</span>
                          <span className="text-[10px] bg-emerald-100/60 text-emerald-800 font-mono font-bold px-2 py-0.5 rounded-full">settings</span>
                        </div>
                        <h4 className="text-xs font-bold text-slate-800 mb-1">Configurações Globais</h4>
                        <p className="text-[11px] text-slate-500 leading-normal mb-3">
                          Armazena o estado de parametrização e permissão de usuários do sistema de forma segura:
                        </p>
                        <ul className="text-[11px] text-slate-600 space-y-1.5 ml-4 list-disc mb-4">
                          <li>Documento <code className="font-mono bg-white px-1 py-0.5 rounded border">global</code>: Guarda regras de prazos, limites de alçada, templates de e-mail, termos do fornecedor e controle de acesso do sistema.</li>
                        </ul>
                      </div>
                      <button
                        onClick={() => handleExportDocument('settings')}
                        className="w-full bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs px-3 py-2.5 rounded-lg border border-slate-200 transition flex items-center justify-center gap-1.5 cursor-pointer mt-auto"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exportar Configurações</span>
                      </button>
                    </div>
                  </div>

                  {/* MASTER EXPORT COMPONENT */}
                  <div className="bg-gradient-to-r from-[#0B192C] to-[#1E2E46] p-5 rounded-xl text-white space-y-3.5 border border-slate-800 shadow-md">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-blue-500/20 rounded-lg border border-blue-500/30">
                        <Database className="w-5 h-5 text-blue-400" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-blue-300">Exportação Completa (Backup Master)</h4>
                        <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
                          Gere um arquivo JSON consolidado contendo todas as coleções, documentos, histórico de revisões, cotações cadastradas e configurações globais de permissão em um único clique.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
                      <button
                        onClick={handleExportAll}
                        className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-lg hover:shadow-blue-500/10 uppercase tracking-wider"
                      >
                        <Download className="w-4 h-4" />
                        <span>Gerar Exportação Completa (JSON)</span>
                      </button>
                      <span className="text-[10px] text-slate-400 font-mono">
                        Backup gerado localmente e seguro.
                      </span>
                    </div>
                  </div>

                  {/* MASTER IMPORT COMPONENT */}
                  <div className="bg-gradient-to-r from-[#0B192C] to-[#1E2E46] p-5 rounded-xl text-white space-y-3.5 border border-slate-800 shadow-md">
                    <div className="flex items-start gap-3">
                      <div className="p-2 bg-amber-500/20 rounded-lg border border-amber-500/30">
                        <Upload className="w-5 h-5 text-amber-400" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">Importação Completa (JSON)</h4>
                        <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
                          Restaure a partir de um arquivo JSON de backup (mesmo formato da Exportação Completa). Esta importação <strong className="text-amber-300">SUBSTITUI o banco atual pelo backup</strong>: todas as cotações, controles e usuários atuais são <strong>apagados</strong> e recriados a partir do arquivo; as configurações globais são reaplicadas. Seu acesso de <strong>administrador é preservado</strong>. Usuários importados entram com senha temporária e troca obrigatória.
                        </p>
                      </div>
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportFile}
                      className="hidden"
                    />

                    <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={importar.isPending}
                        className="w-full sm:w-auto bg-amber-600 hover:bg-amber-500 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-xs px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-lg hover:shadow-amber-500/10 uppercase tracking-wider"
                      >
                        {importar.isPending ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Importando...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="w-4 h-4" />
                            <span>Selecionar arquivo e Importar</span>
                          </>
                        )}
                      </button>
                      <span className="text-[10px] text-slate-400 font-mono">
                        A importação roda no servidor (backend R2DN).
                      </span>
                    </div>
                  </div>

                  {/* Chave de API (BearerAuth) para consumo externo */}
                  <ApiKeySection />
                </div>
              </div>
            )}

          </div>

          {/* Save Section at Bottom */}
          <div className="border-t border-slate-200 p-5 space-y-4 shrink-0 bg-white shadow-lg">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 justify-end">
              <button
                onClick={handleSave}
                disabled={salvar.isPending}
                className="bg-[#0B192C] text-white rounded-xl px-6 py-3.5 flex items-center justify-center gap-2 hover:bg-[#1E2E46] transition cursor-pointer font-bold text-xs uppercase tracking-wider shadow-md hover:shadow-[#0B192C]/15 disabled:opacity-75"
              >
                <Save className="w-4 h-4" />
                {salvar.isPending ? 'Salvando...' : 'Salvar Alterações'}
              </button>
            </div>
          </div>

        </div>

      </div>
    </div>
  </div>
  );
}
