'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { PlusSquare, Trash2, Settings2, Package, Users, FileText, Star, ChevronDown, ChevronUp, X, Copy, Mail, Download, AlertTriangle } from 'lucide-react';
import { cotacoesService } from '@/services/cotacoesService';
import { configuracoesService } from '@/services/configuracoesService';
import { getRemainingDays as calcRemainingDays, getAdjustedDateForUnfreeze } from '@/utils/prazo';
import { copyToClipboard, formatBRL, getHistoryUserFromEmail } from '@/utils/formatters';
import { SHEET_ID, exportarPDF } from '@/utils/exportacao';
import { usePermissions } from '@/context/PermissionContext';
import { useAuth } from '@/context/AuthContext';
import AcaoModal from './AcaoModal';
import AprovacaoModal from './AprovacaoModal';
import SenhaMestraModal from './SenhaMestraModal';

// Texto base do e-mail (idêntico ao ProjetoCRU). Usado quando não há
// template configurado em Configurações (cfg.email_template).
const DEFAULT_EMAIL_TEMPLATE = `Prezado(a) {{NOME_DESTINATARIO}},

Encaminho em anexo o Quadro Comparativo de Propostas ({{CODIGO_COT}}), referente à disciplina de {{DISCIPLINA}}, para a obra {{NOME_OBRA}}.

Foram analisadas {{TOTAL_FORNECEDORES}} propostas, com os seguintes resultados:

• Vencedora global: {{FORNECEDOR_1_NOME}}, com orçamento total de {{FORNECEDOR_1_VALOR}}/mês
• 2º lugar: {{FORNECEDOR_2_NOME}} – {{FORNECEDOR_2_VALOR}} ({{FORNECEDOR_2_VARIACAO}})
• 3º lugar: {{FORNECEDOR_3_NOME}} – {{FORNECEDOR_3_VALOR}} ({{FORNECEDOR_3_VARIACAO}})
• {{FORNECEDOR_4_NOME}}: {{FORNECEDOR_4_OBSERVACAO}}

A proposta vencedora representa uma economia de {{ECONOMIA_VALOR}} ({{ECONOMIA_PERCENTUAL}}) em relação ao segundo colocado. Todas as empresas oferecem prazo de pagamento de {{PRAZO_PAGAMENTO}}.

O escopo inclui: {{ITENS_INCLUSOS}}.

Não estão contemplados no escopo: {{ITENS_NAO_INCLUSOS}}, os quais serão negociados separadamente.

O orçamento encontra-se com status {{STATUS_ORCAMENTO}}, aguardando aprovação.

Qualquer dúvida, estou à disposição.`;

const formatAlphanumericToTitleCase = (text) => {
  if (!text) return '';
  return text
    .split(' ')
    .map(word => {
      if (!word) return '';
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
};

export default function CotacaoEditor({ cotacao }) {
  const qc = useQueryClient();
  const router = useRouter();

  // Garante que as coleções existam como arrays (o backend pode omitir vazias).
  const normalize = (q) => ({
    ...q,
    suppliers: q?.suppliers || [],
    items: q?.items || [],
    inclusions: q?.inclusions || [],
    exclusions: q?.exclusions || [],
  });

  // Estado local de edição inicializado a partir da prop.
  const [activeQuote, setActiveQuote] = useState(() => normalize(cotacao));

  // Configurações reais (prazos/alçada) e permissão de escrita.
  const { hasPermission } = usePermissions();
  const { usuario } = useAuth();
  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const cfg = cfgResp?.data || {};
  const configSettings = {
    prazoCompras: cfg.prazo_compras ?? 3,
    prazoContratos: cfg.prazo_contratos ?? 5,
  };
  // Perfil sem permissão de edição (ex.: visitante) → somente leitura.
  const isReadOnly = !hasPermission('cotacoes:editar');

  // Alçada da gerenciadora: total do fornecedor vencedor abaixo do limite.
  const alcada = Number(cfg.alcada_gerenciadora_max_valor) || 0;
  const totalDoFornecedor = (s) =>
    (activeQuote.items || []).reduce(
      (a, it) => a + (Number(it?.quantity) || 0) * (Number(it?.prices?.[s.id]) || 0),
      0
    ) + (Number(s.freight) || 0) + (Number(s.taxes) || 0);
  const totalVencedor = (activeQuote.suppliers || []).reduce((min, s) => {
    const t = totalDoFornecedor(s);
    return t > 0 && t < min ? t : min;
  }, Infinity);
  const isBelowAlcadaLimit =
    totalVencedor !== Infinity && alcada > 0 && totalVencedor > 0 && totalVencedor < alcada;

  // Sincroniza quando a cotação carregada mudar de ID (troca de registro).
  const idRef = useRef(cotacao?.id);
  const dirtyRef = useRef(false);
  useEffect(() => {
    if (idRef.current !== cotacao?.id) {
      idRef.current = cotacao?.id;
      setActiveQuote(normalize(cotacao));
      dirtyRef.current = false;
    }
  }, [cotacao]);

  // Mutação de persistência (PUT — envia a cotação inteira, coleções substituem).
  const atualizarMutation = useMutation({
    mutationFn: (payload) => cotacoesService.atualizar(activeQuote.id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao salvar alterações'),
  });

  // Autosave debounced: persiste sempre que o estado local muda (após edição do usuário).
  // Nunca autosalva cotação bloqueada (aprovada) — evita sobrescrever o estado do servidor.
  useEffect(() => {
    if (!dirtyRef.current || activeQuote.locked) return;
    const t = setTimeout(() => {
      atualizarMutation.mutate(activeQuote);
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeQuote]);

  // Troca de status via endpoint dedicado do backend (grava histórico + trata freeze no servidor).
  const alterarStatusMutation = useMutation({
    mutationFn: ({ status, comentario }) => cotacoesService.alterarStatus(activeQuote.id, { status, comentario }),
    onSuccess: (res) => {
      dirtyRef.current = false;
      if (res?.data) setActiveQuote(normalize(res.data));
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
      toast.success('Status atualizado.');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao alterar status'),
  });

  // patchActiveQuoteField: aceita (campo, valor) OU um objeto parcial.
  const patchActiveQuoteField = (fieldOrFields, value) => {
    dirtyRef.current = true;
    setActiveQuote(prev => {
      if (typeof fieldOrFields === 'string') {
        return { ...prev, [fieldOrFields]: value };
      }
      return { ...prev, ...fieldOrFields };
    });
  };

  // ---- Handlers de coleções (recriados localmente) ----
  const handle_add_supplier_column = () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const nextLetter = alphabet[activeQuote.suppliers.length] || 'X';
    const newSup = {
      id: `sup-${Date.now()}`,
      name: `Fornecedor ${nextLetter}`,
      contact: '',
      paymentTerm: '',
      freight: 0,
      taxes: 0,
    };
    patchActiveQuoteField('suppliers', [...activeQuote.suppliers, newSup]);
  };

  const handleRemoveSupplierColumn = (id) => {
    const items = activeQuote.items.map(it => {
      const prices = { ...it.prices };
      delete prices[id];
      return { ...it, prices };
    });
    patchActiveQuoteField({
      suppliers: activeQuote.suppliers.filter(s => s.id !== id),
      items,
    });
  };

  const handleUpdateSupplierInfo = (id, field) => {
    patchActiveQuoteField('suppliers', activeQuote.suppliers.map(s => (s.id === id ? { ...s, ...field } : s)));
  };

  const handle_add_item_row = () => {
    const nextNumber = activeQuote.items.length + 1;
    const newItem = {
      id: `item-${Date.now()}`,
      number: nextNumber,
      description: '',
      unit: 'Un',
      quantity: 1,
      prices: {},
    };
    patchActiveQuoteField('items', [...activeQuote.items, newItem]);
  };

  const handleRemoveItemRow = (id) => {
    patchActiveQuoteField('items', activeQuote.items.filter(it => it.id !== id));
  };

  const handleUpdateItemField = (id, field, value) => {
    patchActiveQuoteField('items', activeQuote.items.map(it => (it.id === id ? { ...it, [field]: value } : it)));
  };

  const handleUpdateItemPrice = (itemId, supplierId, value) => {
    const num = value === '' ? undefined : (parseFloat(value) || 0);
    patchActiveQuoteField('items', activeQuote.items.map(it => (
      it.id === itemId ? { ...it, prices: { ...it.prices, [supplierId]: num } } : it
    )));
  };

  const handleAddInclusionRow = () => {
    const nextNumber = activeQuote.inclusions.length + 1;
    patchActiveQuoteField('inclusions', [...activeQuote.inclusions, {
      id: `inc-${Date.now()}`, number: nextNumber, service: '', description: '',
    }]);
  };

  const handleRemoveInclusionRow = (id) => {
    patchActiveQuoteField('inclusions', activeQuote.inclusions.filter(i => i.id !== id));
  };

  const handleUpdateInclusionRow = (id, field, value) => {
    patchActiveQuoteField('inclusions', activeQuote.inclusions.map(i => (i.id === id ? { ...i, [field]: value } : i)));
  };

  const handleAddExclusionRow = () => {
    const nextNumber = activeQuote.exclusions.length + 1;
    patchActiveQuoteField('exclusions', [...activeQuote.exclusions, {
      id: `exc-${Date.now()}`, number: nextNumber, service: '', description: '',
    }]);
  };

  const handleRemoveExclusionRow = (id) => {
    patchActiveQuoteField('exclusions', activeQuote.exclusions.filter(e => e.id !== id));
  };

  const handleUpdateExclusionRow = (id, field, value) => {
    patchActiveQuoteField('exclusions', activeQuote.exclusions.map(e => (e.id === id ? { ...e, [field]: value } : e)));
  };

  // Estado do modal de ação (excluir / desbloquear / unfreeze).
  const [modalAcao, setModalAcao] = useState(null);
  const [aprovacaoAberta, setAprovacaoAberta] = useState(false);
  // Ação pendente que exige senha mestra: 'freeze' (Aguardando Fornecedor) | 'reset' (Reiniciar Contador).
  const [acaoMestra, setAcaoMestra] = useState(null);

  const limitePrazo = () =>
    activeQuote.prazoDias != null
      ? activeQuote.prazoDias
      : activeQuote.formatType === 'Contratos' || activeQuote.formatType === 'Serviço'
      ? configSettings.prazoContratos
      : configSettings.prazoCompras;

  const addHistorico = (base, entry) => [
    {
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      user: 'Sistema',
      ...entry,
    },
    ...(base.history || []),
  ];

  // Congela o prazo (Aguardando Fornecedor).
  const aplicarFreeze = () => {
    const rem = calcRemainingDays(activeQuote.createdAt || activeQuote.date, limitePrazo());
    patchActiveQuoteField({
      status: 'Aguardando Fornecedor',
      frozenAt: new Date().toISOString(),
      frozenRemainingDays: rem,
      history: addHistorico(activeQuote, {
        type: 'status_change',
        fromStatus: activeQuote.status,
        toStatus: 'Aguardando Fornecedor',
        message: 'Status alterado para "Aguardando Fornecedor" (prazo congelado).',
      }),
    });
  };

  // Retoma o prazo (descongela) — após a senha mestra.
  const aplicarUnfreeze = () => {
    const rem = activeQuote.frozenRemainingDays;
    const novoCreatedAt =
      rem != null ? getAdjustedDateForUnfreeze(rem, limitePrazo(), 'iso') : activeQuote.createdAt || new Date().toISOString();
    patchActiveQuoteField({
      status: 'Pendente',
      createdAt: novoCreatedAt,
      frozenAt: undefined,
      frozenRemainingDays: undefined,
      history: addHistorico(activeQuote, {
        type: 'status_change',
        fromStatus: 'Aguardando Fornecedor',
        toStatus: 'Pendente',
        message: 'Prazo retomado (descongelado).',
      }),
    });
  };

  // QUALQUER alteração do Status Interno exige a senha mestra (gate único).
  const handleStatusChange = (novoStatus) => {
    const atual = activeQuote.status;
    if (novoStatus === atual) return;
    if ((novoStatus === 'Aprovado' || novoStatus === 'Aprovado pela Gerenciadora') && !hasPermission('cotacoes:aprovar')) {
      toast.error('Você não tem permissão para aprovar cotações.');
      return;
    }
    setAcaoMestra({ tipo: 'status', novoStatus });
  };

  const handleForceUnlock = () => setModalAcao({ tipo: 'desbloquear' });

  // Reinicia o contador de prazo (após confirmar a senha mestra).
  const aplicarReset = () => {
    patchActiveQuoteField({
      createdAt: new Date().toISOString(),
      frozenAt: undefined,
      frozenRemainingDays: undefined,
    });
  };
  const handleResetTimer = () => setAcaoMestra({ tipo: 'reset' });

  // Executa a ação pendente depois que a senha mestra é validada.
  const executarComSenhaMestra = () => {
    const acao = acaoMestra;
    setAcaoMestra(null);
    if (!acao) return;
    if (acao.tipo === 'reset') {
      aplicarReset();
      return;
    }
    if (acao.tipo === 'excluir') {
      removerMutation.mutate();
      return;
    }
    if (acao.tipo === 'status') {
      const ns = acao.novoStatus;
      if (ns === 'Aprovado' || ns === 'Aprovado pela Gerenciadora') {
        setAprovacaoAberta(true);
        return;
      }
      // Demais status (Aguardando Fornecedor, Pendente, Rascunho, Recusado...) →
      // endpoint do backend: grava histórico e trata freeze/unfreeze no servidor.
      alterarStatusMutation.mutate({ status: ns });
    }
  };

  // Clonar via service.
  const clonarMutation = useMutation({
    mutationFn: () => cotacoesService.clonar(activeQuote.id),
    onSuccess: () => {
      toast.success('Cotação clonada');
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao clonar'),
  });
  const handleCloneQuota = () => clonarMutation.mutate();

  // Excluir via service.
  const removerMutation = useMutation({
    mutationFn: () => cotacoesService.remover(activeQuote.id),
    onSuccess: () => {
      toast.success('Cotação excluída');
      qc.invalidateQueries({ queryKey: ['cotacoes'] });
      router.push('/cotacoes');
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao excluir'),
  });
  const handleDeleteQuotation = () => setAcaoMestra({ tipo: 'excluir' });

  // Executa a ação confirmada no modal (excluir / desbloquear / freeze / unfreeze).
  const executarAcaoModal = (comentario) => {
    const acao = modalAcao;
    setModalAcao(null);
    if (!acao) return;
    if (acao.tipo === 'excluir') {
      removerMutation.mutate();
      return;
    }
    if (acao.tipo === 'desbloquear') {
      patchActiveQuoteField({
        locked: false,
        history: addHistorico(activeQuote, {
          type: 'unlocked',
          message: 'Cotação desbloqueada para edição.',
          justification: comentario,
        }),
      });
      return;
    }
    if (acao.tipo === 'freeze') {
      const rem = calcRemainingDays(activeQuote.createdAt || activeQuote.date, limitePrazo());
      patchActiveQuoteField({
        status: 'Aguardando Fornecedor',
        frozenAt: new Date().toISOString(),
        frozenRemainingDays: rem,
        history: addHistorico(activeQuote, {
          type: 'status_change',
          fromStatus: activeQuote.status,
          toStatus: 'Aguardando Fornecedor',
          message: 'Status alterado para "Aguardando Fornecedor" (prazo congelado).',
          justification: comentario,
        }),
      });
      return;
    }
    if (acao.tipo === 'unfreeze') {
      const rem = activeQuote.frozenRemainingDays;
      const novoCreatedAt =
        rem != null ? getAdjustedDateForUnfreeze(rem, limitePrazo(), 'iso') : activeQuote.createdAt || new Date().toISOString();
      patchActiveQuoteField({
        status: 'Pendente',
        createdAt: novoCreatedAt,
        frozenAt: undefined,
        frozenRemainingDays: undefined,
        history: addHistorico(activeQuote, {
          type: 'status_change',
          fromStatus: 'Aguardando Fornecedor',
          toStatus: 'Pendente',
          message: 'Prazo retomado (descongelado).',
          justification: comentario,
        }),
      });
      return;
    }
  };

  // Config do modal por tipo de ação.
  const configModal = {
    excluir: {
      titulo: 'Excluir cotação',
      descricao: `Tem certeza que deseja excluir a cotação ${activeQuote.number}? Esta ação não pode ser desfeita.`,
      confirmarLabel: 'Excluir',
      cor: 'rose',
    },
    desbloquear: {
      titulo: 'Desbloquear cotação',
      descricao: 'A cotação está bloqueada após aprovação. Informe o motivo para liberar a edição.',
      comentarioLabel: 'Motivo do desbloqueio',
      comentarioObrigatorio: true,
      confirmarLabel: 'Desbloquear',
      cor: 'amber',
    },
    freeze: {
      titulo: 'Congelar prazo',
      descricao: 'A cotação ficará "Aguardando Fornecedor" e o prazo será pausado.',
      comentarioLabel: 'Motivo / observação',
      placeholder: 'Ex.: aguardando retorno do fornecedor...',
      confirmarLabel: 'Congelar',
      cor: 'sky',
    },
    unfreeze: {
      titulo: 'Retomar prazo',
      descricao: 'O prazo será retomado com os dias restantes congelados.',
      comentarioLabel: 'Motivo / observação',
      confirmarLabel: 'Retomar',
      cor: 'emerald',
    },
  };

  // Copiar texto para e-mail — porte fiel do ProjetoCRU (App.tsx handleCopyEmailText).
  // Preenche o template (cfg.email_template) com os dados da cotação, ordena os
  // fornecedores pelo menor total (frete+impostos inclusos), calcula variações e
  // economia, copia para a área de transferência e registra a data de envio na 1ª cópia.
  const handleCopyEmailText = async () => {
    const targetQuote = activeQuote;
    if (!targetQuote) return;

    const template = cfg.email_template || DEFAULT_EMAIL_TEMPLATE;
    if (!template) {
      toast.error('Nenhum texto base configurado.');
      return;
    }

    const sortedSuppliers = [...(targetQuote.suppliers || [])]
      .sort((a, b) => {
        const totalA = totalDoFornecedor(a);
        const totalB = totalDoFornecedor(b);
        // Fornecedores sem valor vão para o fim.
        if (totalA === 0) return 1;
        if (totalB === 0) return -1;
        return totalA - totalB;
      })
      .filter((s) => totalDoFornecedor(s) > 0);

    const winner = sortedSuppliers[0];
    const second = sortedSuppliers[1];

    let text = template;
    text = text.replace(/{{NOME_DESTINATARIO}}/g, '[Nome]');
    text = text.replace(/{{CODIGO_COT}}/g, targetQuote.number || '');
    text = text.replace(/{{DISCIPLINA}}/g, targetQuote.title || '');
    text = text.replace(/{{NOME_OBRA}}/g, targetQuote.projectName || '');
    text = text.replace(/{{TOTAL_FORNECEDORES}}/g, (targetQuote.suppliers || []).length.toString());
    const todosFornecedores = (targetQuote.suppliers || []).map((s) => s.name).filter(Boolean).join(', ');
    text = text.replace(/{{TODOS_FORNECEDORES}}/g, todosFornecedores);

    // Fornecedor 1 a 5.
    for (let i = 0; i < 5; i++) {
      const sup = sortedSuppliers[i];
      const supNumber = i + 1;
      const regexNome = new RegExp(`{{FORNECEDOR_${supNumber}_NOME}}`, 'g');
      const regexValor = new RegExp(`{{FORNECEDOR_${supNumber}_VALOR}}`, 'g');
      const regexVariacao = new RegExp(`{{FORNECEDOR_${supNumber}_VARIACAO}}`, 'g');
      const regexObs = new RegExp(`{{FORNECEDOR_${supNumber}_OBSERVACAO}}`, 'g');

      if (sup) {
        text = text.replace(regexNome, sup.name);
        text = text.replace(regexValor, formatBRL(totalDoFornecedor(sup)));

        if (i > 0 && winner) {
          const totalWinner = totalDoFornecedor(winner);
          const totalThis = totalDoFornecedor(sup);
          const varPerc = ((totalThis - totalWinner) / totalWinner) * 100;
          text = text.replace(regexVariacao, `+${varPerc.toFixed(1)}% em relação à vencedora`);
        } else {
          text = text.replace(regexVariacao, '');
        }
        text = text.replace(regexObs, '');
      } else {
        text = text.replace(regexNome, '');
        text = text.replace(regexValor, '');
        text = text.replace(regexVariacao, '');
        text = text.replace(regexObs, '');
      }
    }

    if (winner && second) {
      const totalWinner = totalDoFornecedor(winner);
      const totalSecond = totalDoFornecedor(second);
      const economy = totalSecond - totalWinner;
      const economyPerc = (economy / totalSecond) * 100;
      text = text.replace(/{{ECONOMIA_VALOR}}/g, formatBRL(economy));
      text = text.replace(/{{ECONOMIA_PERCENTUAL}}/g, `${economyPerc.toFixed(1)}%`);
    } else {
      text = text.replace(/{{ECONOMIA_VALOR}}/g, 'R$ 0,00');
      text = text.replace(/{{ECONOMIA_PERCENTUAL}}/g, '0%');
    }

    text = text.replace(/{{PRAZO_PAGAMENTO}}/g, winner ? (winner.paymentTerm || 'a negociar') : 'a negociar');

    const inclusos = (targetQuote.inclusions || []).map((inc) => inc.service).join(', ');
    const naoInclusos = (targetQuote.exclusions || []).map((exc) => exc.service).join(', ');

    text = text.replace(/{{ITENS_INCLUSOS}}/g, inclusos || '-');
    text = text.replace(/{{ITENS_NAO_INCLUSOS}}/g, naoInclusos || '-');

    let friendlyStatus = 'Pendente';
    if (targetQuote.status === 'Aprovado') {
      friendlyStatus = 'Aprovado cliente';
    } else if (targetQuote.status === 'Aprovado pela Gerenciadora') {
      friendlyStatus = 'Aprovado pela Gerenciadora';
    }
    text = text.replace(/{{STATUS_ORCAMENTO}}/g, friendlyStatus);

    // Remove linhas de bullets que ficaram vazias (menos de N fornecedores).
    const cleanLines = text
      .split('\n')
      .filter((line) => {
        if (line.match(/2º lugar:.*–.*\(\)/) || line.match(/2º lugar:.*-.*\(\)/)) return false;
        if (line.match(/3º lugar:.*–.*\(\)/) || line.match(/3º lugar:.*-.*\(\)/)) return false;
        if (line.trim() === '• :') return false;
        if (line.trim() === '•') return false;
        return true;
      })
      .join('\n');

    const copied = await copyToClipboard(cleanLines);
    if (copied) {
      toast.success('Texto para e-mail copiado diretamente para a área de transferência!');

      // Registra a data de envio na primeira cópia (não sobrescreve cotação bloqueada).
      if (!targetQuote.emailSentAt && !targetQuote.locked) {
        const historyEntry = {
          id: `hist-${Date.now()}-email`,
          timestamp: new Date().toISOString(),
          type: 'general',
          user: getHistoryUserFromEmail(usuario?.email),
          message: 'Texto de e-mail copiado pela primeira vez. Data de envio registrada.',
        };
        patchActiveQuoteField({
          emailSentAt: new Date().toISOString(),
          history: [...(targetQuote.history || []), historyEntry],
        });
      }
    } else {
      toast.info('Não foi possível copiar automaticamente. Selecione o texto manualmente.');
    }
  };

  // Exportar PDF — mesma exportação de "Opções de Exportação > PDF" do Header:
  // usa o quadro comparativo (SHEET_ID) montado na página de detalhe.
  const handleExportPDF = async () => {
    const el = typeof document !== 'undefined' ? document.getElementById(SHEET_ID) : null;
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

  const [collapsedSections, setCollapsedSections] = useState({
    dadosGerais: false,
    fornecedores: false,
    servicos: false,
    condicoes: false,
    gerenciadora: false,
  });

  // Rapid Actions Modal State
  const [openModal, setOpenModal] = useState(null);

  // Supplier modal inputs
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supPayment, setSupPayment] = useState('30dd');
  const [supFreight, setSupFreight] = useState(0);
  const [supTaxes, setSupTaxes] = useState(0);

  // Item modal inputs
  const [itemDesc, setItemDesc] = useState('');
  const [itemUnit, setItemUnit] = useState('Un');
  const [itemQty, setItemQty] = useState(1);
  const [itemPrices, setItemPrices] = useState({});

  // Inclusion modal inputs
  const [incService, setIncService] = useState('');
  const [incDesc, setIncDesc] = useState('');

  // Exclusion modal inputs
  const [excService, setExcService] = useState('');
  const [excDesc, setExcDesc] = useState('');

  // Gerenciadora modal inputs
  const [modalManagerChoiceSupId, setModalManagerChoiceSupId] = useState('');
  const [modalManagerChoiceJust, setModalManagerChoiceJust] = useState('');

  // Open helper functions
  const openSupplierModal = () => {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const nextLetter = alphabet[activeQuote.suppliers.length] || 'X';
    setSupName(`Fornecedor ${nextLetter}`);
    setSupContact('');
    setSupPayment('30dd');
    setSupFreight(0);
    setSupTaxes(0);
    setOpenModal('supplier');
  };

  const openItemModal = () => {
    setItemDesc('');
    setItemUnit('Un');
    setItemQty(1);
    const initialPrices = {};
    activeQuote.suppliers.forEach(s => {
      initialPrices[s.id] = 0;
    });
    setItemPrices(initialPrices);
    setOpenModal('item');
  };

  const openInclusionModal = () => {
    setIncService('');
    setIncDesc('');
    setOpenModal('inclusion');
  };

  const openExclusionModal = () => {
    setExcService('');
    setExcDesc('');
    setOpenModal('exclusion');
  };

  const openGerenciadoraModal = () => {
    setModalManagerChoiceSupId(activeQuote.managerChoiceSupplierId || '');
    setModalManagerChoiceJust(activeQuote.managerChoiceJustification || '');
    setOpenModal('gerenciadora');
  };

  // Save handlers
  const handleSaveSupplier = (e) => {
    e.preventDefault();
    if (!supName.trim()) return;

    const newSup = {
      id: `sup-${Date.now()}`,
      name: formatAlphanumericToTitleCase(supName.trim()),
      contact: formatAlphanumericToTitleCase(supContact.trim()) || undefined,
      paymentTerm: formatAlphanumericToTitleCase(supPayment.trim()) || undefined,
      freight: supFreight,
      taxes: supTaxes
    };

    patchActiveQuoteField('suppliers', [...activeQuote.suppliers, newSup]);
    setOpenModal(null);
  };

  const handleSaveItem = (e) => {
    e.preventDefault();
    if (!itemDesc.trim()) return;

    const processedPrices = {};
    activeQuote.suppliers.forEach(sup => {
      const priceVal = itemPrices[sup.id];
      processedPrices[sup.id] = priceVal !== undefined ? priceVal : undefined;
    });

    const nextNumber = activeQuote.items.length + 1;
    const newItem = {
      id: `item-${Date.now()}`,
      number: nextNumber,
      description: formatAlphanumericToTitleCase(itemDesc.trim()),
      unit: formatAlphanumericToTitleCase(itemUnit.trim()) || 'Un',
      quantity: itemQty,
      prices: processedPrices
    };

    patchActiveQuoteField('items', [...activeQuote.items, newItem]);
    setOpenModal(null);
  };

  const handleSaveInclusion = (e) => {
    e.preventDefault();
    if (!incService.trim()) return;

    const nextNumber = activeQuote.inclusions.length + 1;
    const newInc = {
      id: `inc-${Date.now()}`,
      number: nextNumber,
      service: formatAlphanumericToTitleCase(incService.trim()),
      description: incDesc.trim() || ''
    };

    patchActiveQuoteField('inclusions', [...activeQuote.inclusions, newInc]);
    setOpenModal(null);
  };

  const handleSaveExclusion = (e) => {
    e.preventDefault();
    if (!excService.trim()) return;

    const nextNumber = activeQuote.exclusions.length + 1;
    const newExc = {
      id: `exc-${Date.now()}`,
      number: nextNumber,
      service: formatAlphanumericToTitleCase(excService.trim()),
      description: excDesc.trim() || ''
    };

    patchActiveQuoteField('exclusions', [...activeQuote.exclusions, newExc]);
    setOpenModal(null);
  };

  const handleSaveGerenciadora = (e) => {
    e.preventDefault();
    patchActiveQuoteField({
      managerChoiceSupplierId: modalManagerChoiceSupId || undefined,
      managerChoiceJustification: modalManagerChoiceSupId ? modalManagerChoiceJust.trim() : undefined
    });
    setOpenModal(null);
  };

  const toggleSection = (section) => {
    setCollapsedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const isAllCollapsed = Object.values(collapsedSections).every(Boolean);

  const toggleAllSections = () => {
    const targetState = !isAllCollapsed;
    setCollapsedSections({
      dadosGerais: targetState,
      fornecedores: targetState,
      servicos: targetState,
      condicoes: targetState,
      gerenciadora: targetState,
    });
  };

  // Date is editable only if:
  // 1. It is empty (not filled yet)
  // 2. Or the quote was created in the last 10 minutes (allowing correction during initial setup)
  const isDateEditable = (() => {
    if (!activeQuote.date) return true;
    if (!activeQuote.createdAt) return false;
    const createdTime = new Date(activeQuote.createdAt).getTime();
    const tenMinutesInMs = 10 * 60 * 1000;
    return (Date.now() - createdTime) < tenMinutesInMs;
  })();

  const handleFormatTypeChange = (newType) => {
    if (activeQuote.locked) return;
    const defaultDays = (newType === 'Contratos' || newType === 'Serviço')
      ? (configSettings?.prazoContratos ?? 5)
      : (configSettings?.prazoCompras ?? 3);
    patchActiveQuoteField({
      formatType: newType,
      prazoDias: defaultDays
    });
  };

  const handlePrazoDiasChange = (days) => {
    if (activeQuote.locked) return;
    patchActiveQuoteField('prazoDias', days);
  };

  // Timer calculation
  const getRemainingDays = () => {
    const limit = activeQuote.prazoDias !== undefined
      ? activeQuote.prazoDias
      : ((activeQuote.formatType === 'Contratos' || activeQuote.formatType === 'Serviço')
          ? (configSettings?.prazoContratos ?? 5)
          : (configSettings?.prazoCompras ?? 3));

    return calcRemainingDays(activeQuote.createdAt, limit);
  };
  const remainingDays = getRemainingDays();
  const isDelayed = remainingDays < 0;

  return (
    <section className="no-print bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col relative overflow-visible">
      {/* Sticky Header and Quick Actions Container */}
      <div className="sticky top-0 z-30 bg-[#0B192C] rounded-t-xl shadow-sm">
        {/* Header: Painel de Preenchimento da Proposta */}
        <div className="bg-[#0B192C] px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-t-xl border-b border-[#1E2E46]/40">
          <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
            Painel de Preenchimento da Proposta
            {activeQuote.locked && (
              <span className="bg-zinc-800 text-white px-2 py-0.5 rounded text-[10px] uppercase font-black">Bloqueado</span>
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
              <span className="text-[10px] uppercase text-zinc-350 font-bold">Prazo:</span>
              <span className={`text-xs font-mono font-bold ${activeQuote.status === 'Rascunho' ? 'text-zinc-300' : isDelayed ? 'text-rose-400' : 'text-emerald-400'}`}>
                {activeQuote.status === 'Rascunho' ? 'Não iniciado (Rascunho)' : isDelayed ? `${Math.abs(remainingDays)} dias atrasado` : `${remainingDays} dias restantes`}
              </span>
              {activeQuote.status !== 'Rascunho' && (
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

            {activeQuote.locked && (
              <button onClick={handleForceUnlock} className="bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-white px-3 py-1.5 rounded-lg text-xs font-bold transition border border-[#2E3F59]/80">
                Desbloquear
              </button>
            )}
          </div>
        </div>

        {/* BARRA DE AÇÕES RÁPIDAS (LOGO ABAIXO DO TÍTULO DO PAINEL) */}
        <div className="bg-[#0B192C] border-b border-[#1E2E46]/40 px-5 py-3 flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs pb-3">
          {/* Ações do Lado Esquerdo */}
          <div className="flex flex-row flex-wrap items-center gap-2.5">
            <span className="text-[10px] uppercase font-bold text-zinc-400 mr-1.5 shrink-0">Ações Rápidas:</span>

            <button
              type="button"
              onClick={openSupplierModal}
              disabled={isReadOnly}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PlusSquare className="w-4 h-4 text-indigo-400 shrink-0" />
              Fornecedor
            </button>

            <button
              type="button"
              onClick={openItemModal}
              disabled={isReadOnly}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0" />
              {activeQuote.formatType === 'Serviço' ? 'Serviço' : 'Insumo'}
            </button>

            <button
              type="button"
              onClick={openInclusionModal}
              disabled={isReadOnly}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PlusSquare className="w-4 h-4 text-teal-400 shrink-0" />
              Inclusões
            </button>

            <button
              type="button"
              onClick={openExclusionModal}
              disabled={isReadOnly}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <PlusSquare className="w-4 h-4 text-rose-400 shrink-0" />
              Restrições
            </button>

            <button
              type="button"
              onClick={openGerenciadoraModal}
              disabled={isReadOnly}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Star className="w-4 h-4 text-amber-400 shrink-0" />
              Escolha Gerenciadora
            </button>
          </div>

          {/* Ações do Lado Direito */}
          <div className="flex flex-row flex-wrap items-center gap-2.5">
            {handleExportPDF && (
              <button
                type="button"
                onClick={handleExportPDF}
                className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0"
                title="Exportar Proposta do Vencedor como PDF"
              >
                <Download className="w-4 h-4 text-slate-400 shrink-0" />
                <span>PDF</span>
              </button>
            )}

            {handleCopyEmailText && (
              <button
                type="button"
                onClick={() => handleCopyEmailText()}
                className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0"
                title="Copiar texto para enviar por e-mail"
              >
                <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Texto p/ E-mail</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleCloneQuota(activeQuote)}
              disabled={isReadOnly}
              className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-[#1E2E46] text-slate-100 hover:text-white px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-[#2E3F59] shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              title="Clonar esta cotação como nova versão"
            >
              <Copy className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Clonar</span>
            </button>

            {handleDeleteQuotation && (
              <button
                type="button"
                onClick={() => handleDeleteQuotation(activeQuote.id, activeQuote.number)}
                disabled={isReadOnly}
                className="flex items-center gap-1.5 bg-[#1E2E46]/80 hover:bg-rose-950/40 text-slate-100 hover:text-rose-200 px-3 py-1.5 rounded-lg border border-[#2E3F59]/80 hover:border-rose-900 shadow-sm font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                title="Excluir do controle"
              >
                <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Excluir</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="p-6 max-h-[650px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-slate-100 space-y-6">
        <fieldset disabled={isReadOnly} className="space-y-6 block w-full">
          {/* SECTION 1: DADOS GERAIS */}
        <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
          <div
            onClick={() => toggleSection('dadosGerais')}
            className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
          >
            <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <FileText className="w-4 h-4 text-slate-500" />
              1. Dados Gerais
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
            <div className="p-4 bg-white grid grid-cols-1 md:grid-cols-6 gap-4 text-xs">
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Título do Quadro</label>
                <input
                  type="text"
                  value={activeQuote.title}
                  onChange={(e) => patchActiveQuoteField('title', e.target.value)}
                  onBlur={(e) => patchActiveQuoteField('title', formatAlphanumericToTitleCase(e.target.value))}
                  placeholder="Ex: TOPOGRAFIA - VALOR MENSAL"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1">
                  Responsável pelo Preenchimento <span className="text-rose-500 font-bold">*</span>
                </label>
                <input
                  type="text"
                  value={activeQuote.filledBy || ''}
                  onChange={(e) => patchActiveQuoteField('filledBy', e.target.value)}
                  placeholder="Nome de quem preencheu"
                  className={`w-full px-3 py-2 border rounded-lg focus:outline-none focus:ring-1 bg-slate-50/50 text-slate-800 transition-colors ${
                    !activeQuote.filledBy?.trim()
                      ? 'border-rose-200 focus:ring-rose-400 focus:border-rose-400'
                      : 'border-slate-200 focus:ring-slate-400 focus:border-slate-400'
                  }`}
                />
                {!activeQuote.filledBy?.trim() && (
                  <span className="text-[10px] text-rose-500 font-medium block mt-1">Este campo é obrigatório.</span>
                )}
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Numeração de Controle</label>
                <input
                  type="text"
                  value={activeQuote.number}
                  onChange={(e) => patchActiveQuoteField('number', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800 font-mono"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1">
                  Formato {activeQuote.locked && <span className="text-amber-600 font-bold font-mono text-[9px]">🔒</span>}
                </label>
                <select
                  id="select-formato-type"
                  disabled={activeQuote.locked}
                  value={(activeQuote.formatType === 'Contratos' || activeQuote.formatType === 'Serviço') ? 'Serviço' : 'Compras'}
                  onChange={(e) => handleFormatTypeChange(e.target.value)}
                  className={`w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-white text-slate-800 font-bold transition ${
                    activeQuote.locked ? 'opacity-70 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200' : 'hover:border-slate-300'
                  }`}
                >
                  <option value="Compras">Compras</option>
                  <option value="Serviço">Serviço</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  Data de Registro {(!isDateEditable || activeQuote.locked) && <span className="text-amber-600 font-bold font-mono text-[9px]">🔒</span>}
                </label>
                <input
                  type="date"
                  value={activeQuote.date}
                  onChange={(e) => patchActiveQuoteField('date', e.target.value)}
                  disabled={!isDateEditable || activeQuote.locked}
                  className={`w-full px-2 py-1 h-8 text-[11px] border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 text-slate-800 transition ${
                    (!isDateEditable || activeQuote.locked)
                      ? 'opacity-70 cursor-not-allowed bg-slate-100 text-slate-400'
                      : 'bg-slate-50/50 hover:border-slate-300'
                  }`}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Status Interno</label>
                <select
                  value={activeQuote.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-slate-50/50 text-slate-800"
                >
                  <option value="Rascunho">Rascunho</option>
                  <option value="Pendente">Pendente</option>
                  <option value="Aguardando Fornecedor">Aguardando retorno fornecedor</option>
                  <option value="Aprovado">Aprovado cliente</option>
                  {(isBelowAlcadaLimit || activeQuote.status === 'Aprovado pela Gerenciadora') && (
                    <option value="Aprovado pela Gerenciadora">Aprovado pela Gerenciadora</option>
                  )}
                </select>
              </div>
            </div>
          )}
        </section>

        {/* SECTION 2: ESCOLHA DA GERENCIADORA */}
        <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
          <div
            onClick={() => toggleSection('gerenciadora')}
            className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
          >
            <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <Star className="w-4 h-4 text-slate-500 fill-slate-500" />
              2. Escolha da Gerenciadora
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                {collapsedSections.gerenciadora ? "Expandir" : "Recolher"}
              </span>
              {collapsedSections.gerenciadora ? (
                <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
              ) : (
                <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
              )}
            </div>
          </div>

          {!collapsedSections.gerenciadora && (
            <div className="p-4 bg-white grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
              <div className="md:col-span-1">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Selecionar Fornecedor</label>
                <select
                  value={activeQuote.managerChoiceSupplierId || ''}
                  onChange={(e) => patchActiveQuoteField('managerChoiceSupplierId', e.target.value || undefined)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-white text-slate-800 font-medium"
                >
                  <option value="">Melhor Preço</option>
                  {activeQuote.suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">Justificativa / Motivo da Escolha</label>
                <textarea
                  value={activeQuote.managerChoiceSupplierId ? (activeQuote.managerChoiceJustification || '') : ''}
                  onChange={(e) => patchActiveQuoteField('managerChoiceJustification', e.target.value)}
                  onBlur={(e) => patchActiveQuoteField('managerChoiceJustification', formatAlphanumericToTitleCase(e.target.value))}
                  disabled={!activeQuote.managerChoiceSupplierId}
                  rows={1}
                  className={`w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 focus:border-slate-400 bg-white text-slate-800 ${!activeQuote.managerChoiceSupplierId ? 'opacity-60 bg-slate-50 cursor-not-allowed' : ''}`}
                />
              </div>
            </div>
          )}
        </section>

        {/* SECTION 3: FORNECEDORES PARTICIPANTES */}
        <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
          <div
            onClick={() => toggleSection('fornecedores')}
            className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
          >
            <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <Users className="w-4 h-4 text-slate-500" />
              3. Fornecedores Participantes
            </h3>
            <div className="flex items-center gap-3">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedSections(prev => ({ ...prev, fornecedores: false }));
                  handle_add_supplier_column();
                }}
                className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer border border-slate-200"
              >
                <PlusSquare className="w-3 h-3 text-slate-500" /> Adicionar
              </button>
              <div className="flex items-center gap-1 border-l border-slate-300 pl-3">
                <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                  {collapsedSections.fornecedores ? "Expandir" : "Recolher"}
                </span>
                {collapsedSections.fornecedores ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                )}
              </div>
            </div>
          </div>

          {!collapsedSections.fornecedores && (
            <div className="p-4 bg-white">
              {activeQuote.suppliers.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-lg border border-slate-200 text-center">Nenhum fornecedor adicionado.</p>
              ) : (
                <div className="space-y-3">
                  {activeQuote.suppliers.map((sup, index) => (
                    <div key={sup.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50 relative pr-12 group">
                      <div className="absolute -left-3 -top-3 w-6 h-6 bg-slate-800 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white">
                        {index + 1}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                        <div className="md:col-span-2">
                          <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Nome do Fornecedor</label>
                          <input
                            type="text" value={sup.name}
                            onChange={e => handleUpdateSupplierInfo(sup.id, { name: e.target.value })}
                            onBlur={e => handleUpdateSupplierInfo(sup.id, { name: formatAlphanumericToTitleCase(e.target.value) })}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Contato</label>
                          <input
                            type="text" value={sup.contact || ''}
                            onChange={e => handleUpdateSupplierInfo(sup.id, { contact: e.target.value })}
                            onBlur={e => handleUpdateSupplierInfo(sup.id, { contact: formatAlphanumericToTitleCase(e.target.value) })}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Prazo/Cond. Pgto</label>
                          <input
                            type="text" value={sup.paymentTerm || ''}
                            onChange={e => handleUpdateSupplierInfo(sup.id, { paymentTerm: e.target.value })}
                            onBlur={e => handleUpdateSupplierInfo(sup.id, { paymentTerm: formatAlphanumericToTitleCase(e.target.value) })}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white"
                          />
                        </div>
                        <div className="flex gap-2">
                          <div className="flex-1">
                            <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Frete (R$)</label>
                            <input
                              type="number" step="0.01" value={sup.freight || ''} onChange={e => handleUpdateSupplierInfo(sup.id, { freight: parseFloat(e.target.value) || 0 })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white font-mono"
                            />
                          </div>
                          <div className="flex-1">
                            <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Impostos (R$)</label>
                            <input
                              type="number" step="0.01" value={sup.taxes || ''} onChange={e => handleUpdateSupplierInfo(sup.id, { taxes: parseFloat(e.target.value) || 0 })}
                              className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white font-mono"
                            />
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveSupplierColumn(sup.id, sup.name)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 p-1.5 bg-white rounded-lg border border-slate-200 shadow-sm transition cursor-pointer"
                        title="Remover Fornecedor"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION 4: SERVIÇOS E VALORES UNITÁRIOS */}
        <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
          <div
            onClick={() => toggleSection('servicos')}
            className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
          >
            <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <Package className="w-4 h-4 text-slate-500" />
              {activeQuote.formatType === 'Serviço' ? '4. Serviços e valores unitários' : '4. Insumos e valores unitários'}
            </h3>
            <div className="flex items-center gap-3">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsedSections(prev => ({ ...prev, servicos: false }));
                  handle_add_item_row();
                }}
                className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer border border-slate-200"
              >
                <PlusSquare className="w-3 h-3 text-slate-500" /> Adicionar
              </button>
              <div className="flex items-center gap-1 border-l border-slate-300 pl-3">
                <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                  {collapsedSections.servicos ? "Expandir" : "Recolher"}
                </span>
                {collapsedSections.servicos ? (
                  <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                ) : (
                  <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
                )}
              </div>
            </div>
          </div>

          {!collapsedSections.servicos && (
            <div className="p-4 bg-white">
              {activeQuote.items.length === 0 ? (
                <p className="text-xs text-slate-500 bg-slate-50 p-4 rounded-lg border border-slate-200 text-center">Nenhum serviço adicionado.</p>
              ) : (
                <div className="space-y-4">
                  {activeQuote.items.map((item, index) => (
                    <div key={item.id} className="p-4 border border-slate-200 rounded-lg bg-slate-50 space-y-4 relative pr-12 group">
                      <div className="absolute -left-3 -top-3 w-6 h-6 bg-slate-800 text-white rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-white">
                        {index + 1}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-8">
                          <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">
                            {activeQuote.formatType === 'Serviço' ? 'Descrição do Serviço' : 'Descrição do insumo'}
                          </label>
                          <input
                            type="text" value={item.description}
                            onChange={e => handleUpdateItemField(item.id, 'description', e.target.value)}
                            onBlur={e => handleUpdateItemField(item.id, 'description', formatAlphanumericToTitleCase(e.target.value))}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Und.</label>
                          <input
                            type="text" value={item.unit}
                            onChange={e => handleUpdateItemField(item.id, 'unit', e.target.value)}
                            onBlur={e => handleUpdateItemField(item.id, 'unit', formatAlphanumericToTitleCase(e.target.value))}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white text-center"
                          />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-[9px] text-slate-400 font-bold uppercase mb-1">Qtd.</label>
                          <input
                            type="number" step="any" min="0" value={item.quantity} onChange={e => handleUpdateItemField(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                            className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-slate-400 bg-white text-center font-mono"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveItemRow(item.id)}
                        className="absolute right-3 top-[36px] text-slate-400 hover:text-rose-500 p-1.5 bg-white rounded-lg border border-slate-200 shadow-sm transition cursor-pointer"
                        title="Remover Serviço"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>

                      {activeQuote.suppliers.length > 0 && (
                        <div className="pt-4 border-t border-slate-200">
                          <label className="block text-[10px] text-slate-500 font-bold uppercase mb-3">Valores Unitários informados (R$)</label>
                          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
                            {activeQuote.suppliers.map(sup => {
                              const price = item.prices[sup.id];
                              const isPriceEmptyOrZero = price === undefined || price === null || price === 0 || Number(price) === 0;
                              return (
                                <div
                                  key={sup.id}
                                  className={`p-2 border rounded-lg transition-all duration-200 ${
                                    isPriceEmptyOrZero
                                      ? 'bg-amber-50/45 border-amber-300 border-dashed shadow-sm'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <label className="block text-[9px] text-slate-400 font-bold uppercase truncate" title={sup.name}>
                                      {sup.name}
                                    </label>
                                    {isPriceEmptyOrZero && (
                                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" title="Sem cotação" />
                                    )}
                                  </div>
                                  <input
                                    type="number" step="0.01" min="0"
                                    value={price !== undefined ? price : ''}
                                    onChange={e => handleUpdateItemPrice(item.id, sup.id, e.target.value)}
                                    placeholder="0,00"
                                    className={`w-full px-2 py-1.5 border rounded text-xs font-mono transition-all duration-200 ${
                                      isPriceEmptyOrZero
                                        ? 'border-amber-200 focus:ring-amber-400 focus:border-amber-400 bg-white placeholder-amber-400/50'
                                        : 'border-slate-200 focus:ring-slate-400 bg-slate-50'
                                    }`}
                                  />
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION 5: CONDIÇÕES COMERCIAIS */}
        <section className="border border-slate-200/80 rounded-xl overflow-hidden bg-slate-50/25">
          <div
            onClick={() => toggleSection('condicoes')}
            className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200 cursor-pointer select-none group hover:bg-slate-100 transition"
          >
            <h3 className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
              <Settings2 className="w-4 h-4 text-slate-500" />
              5. Condições Comerciais
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-500 transition">
                {collapsedSections.condicoes ? "Expandir" : "Recolher"}
              </span>
              {collapsedSections.condicoes ? (
                <ChevronDown className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
              ) : (
                <ChevronUp className="w-4 h-4 text-slate-400 group-hover:text-slate-600 transition" />
              )}
            </div>
          </div>

          {!collapsedSections.condicoes && (
            <div className="p-4 bg-white grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] font-bold text-emerald-700 uppercase">Inclusões & Obrigações</h4>
                  <button
                    onClick={handleAddInclusionRow}
                    className="flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2 py-1 rounded text-[10px] font-bold transition"
                  >
                    <PlusSquare className="w-3 h-3" /> Adicionar
                  </button>
                </div>
                <div className="space-y-2">
                  {activeQuote.inclusions.length === 0 ? (
                    <p className="text-[10px] text-slate-400">Nenhuma inclusão adicionada.</p>
                  ) : (
                    activeQuote.inclusions.map((inc) => (
                      <div key={inc.id} className="flex gap-2 items-center bg-emerald-50/30 p-2 rounded-lg border border-emerald-100 relative pr-8">
                        <input
                          type="text"
                          value={inc.service}
                          onChange={(e) => handleUpdateInclusionRow(inc.id, 'service', e.target.value)}
                          onBlur={(e) => handleUpdateInclusionRow(inc.id, 'service', formatAlphanumericToTitleCase(e.target.value))}
                          placeholder="Tópico de Inclusão"
                          className="flex-1 px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-emerald-400 bg-white font-medium text-slate-700"
                        />
                        <button
                          onClick={() => handleRemoveInclusionRow(inc.id)}
                          className="absolute right-2 text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] font-bold text-rose-700 uppercase">Exclusões & Restrições</h4>
                  <button
                    onClick={handleAddExclusionRow}
                    className="flex items-center gap-1 bg-rose-50 hover:bg-rose-100 text-rose-700 px-2 py-1 rounded text-[10px] font-bold transition"
                  >
                    <PlusSquare className="w-3 h-3" /> Adicionar
                  </button>
                </div>
                <div className="space-y-2">
                  {activeQuote.exclusions.length === 0 ? (
                    <p className="text-[10px] text-slate-400">Nenhuma exclusão adicionada.</p>
                  ) : (
                    activeQuote.exclusions.map((exc) => (
                      <div key={exc.id} className="flex gap-2 items-center bg-rose-50/30 p-2 rounded-lg border border-rose-100 relative pr-8">
                        <input
                          type="text"
                          value={exc.service}
                          onChange={(e) => handleUpdateExclusionRow(exc.id, 'service', e.target.value)}
                          onBlur={(e) => handleUpdateExclusionRow(exc.id, 'service', formatAlphanumericToTitleCase(e.target.value))}
                          placeholder="Tópico de Exclusão ou Restrição"
                          className="flex-1 px-2 py-1.5 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-rose-400 bg-white font-medium text-slate-700"
                        />
                        <button
                          onClick={() => handleRemoveExclusionRow(exc.id)}
                          className="absolute right-2 text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
        </fieldset>

      </div>

      {/* RAPID ACTION MODALS */}
      {openModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-xs uppercase tracking-wider flex items-center gap-2">
                {openModal === 'gerenciadora' ? (
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400 shrink-0" />
                ) : (
                  <PlusSquare className="w-4 h-4 text-indigo-400 shrink-0" />
                )}
                {openModal === 'supplier' && "Adicionar Novo Fornecedor"}
                {openModal === 'item' && (activeQuote.formatType === 'Serviço' ? "Adicionar Novo Serviço" : "Adicionar Novo Insumo")}
                {openModal === 'inclusion' && "Adicionar Nova Inclusão / Obrigação"}
                {openModal === 'exclusion' && "Adicionar Nova Restrição / Exclusão"}
                {openModal === 'gerenciadora' && "Escolha da Gerenciadora"}
              </h3>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="text-slate-400 hover:text-white p-1 hover:bg-slate-800 rounded transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content (Form) */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs no-scrollbar">
              {openModal === 'supplier' && (
                <form onSubmit={handleSaveSupplier} className="space-y-4">
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Nome do Fornecedor</label>
                    <input
                      type="text"
                      required
                      value={supName}
                      onChange={e => setSupName(e.target.value)}
                      placeholder="Ex: Fornecedor A"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Contato</label>
                    <input
                      type="text"
                      value={supContact}
                      onChange={e => setSupContact(e.target.value)}
                      placeholder="Ex: João da Silva - joao@empresa.com"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Prazo/Condição Pgto</label>
                    <input
                      type="text"
                      value={supPayment}
                      onChange={e => setSupPayment(e.target.value)}
                      placeholder="Ex: 30dd"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-500 font-bold uppercase mb-1">Frete (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={supFreight || ''}
                        onChange={e => setSupFreight(parseFloat(e.target.value) || 0)}
                        placeholder="0.00"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 font-bold uppercase mb-1">Impostos (R$)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={supTaxes || ''}
                        onChange={e => setSupTaxes(parseFloat(e.target.value) || 0)}
                        placeholder="0.00"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 font-mono"
                      />
                    </div>
                  </div>
                  <div className="pt-4 border-t border-slate-150 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenModal(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition font-bold cursor-pointer"
                    >
                      Salvar Fornecedor
                    </button>
                  </div>
                </form>
              )}

              {openModal === 'item' && (
                <form onSubmit={handleSaveItem} className="space-y-4">
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">
                      {activeQuote.formatType === 'Serviço' ? 'Descrição do Serviço' : 'Descrição do insumo'}
                    </label>
                    <input
                      type="text"
                      required
                      value={itemDesc}
                      onChange={e => setItemDesc(e.target.value)}
                      placeholder="Ex: Fornecimento de cimento CP-II"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-slate-500 font-bold uppercase mb-1">Unidade</label>
                      <input
                        type="text"
                        required
                        value={itemUnit}
                        onChange={e => setItemUnit(e.target.value)}
                        placeholder="Ex: Un, M3, H, Kg"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 text-center font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 font-bold uppercase mb-1">Quantidade</label>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={itemQty || ''}
                        onChange={e => setItemQty(parseFloat(e.target.value) || 0)}
                        placeholder="1"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 text-center font-mono"
                      />
                    </div>
                  </div>

                  {activeQuote.suppliers.length > 0 && (
                    <div className="pt-3 border-t border-slate-100">
                      <label className="block text-slate-500 font-bold uppercase mb-2">Preencher Valores Unitários por Fornecedor (R$)</label>
                      <div className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200 max-h-48 overflow-y-auto no-scrollbar">
                        {activeQuote.suppliers.map(sup => (
                          <div key={sup.id} className="flex items-center justify-between gap-4">
                            <span className="font-semibold text-slate-700 truncate max-w-[200px]" title={sup.name}>
                              {sup.name}
                            </span>
                            <div className="relative w-36">
                              <span className="absolute left-2.5 top-2 text-slate-400 font-mono text-[10px]">R$</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={itemPrices[sup.id] !== undefined && itemPrices[sup.id] !== 0 ? itemPrices[sup.id] : ''}
                                onChange={e => setItemPrices(prev => ({
                                  ...prev,
                                  [sup.id]: parseFloat(e.target.value) || 0
                                }))}
                                className="w-full pl-8 pr-2 py-1.5 border border-slate-250 rounded text-xs focus:outline-none focus:ring-1 focus:ring-slate-400 bg-white font-mono text-right text-slate-800"
                                placeholder="0.00"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-150 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenModal(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition font-bold cursor-pointer"
                    >
                      {activeQuote.formatType === 'Serviço' ? 'Salvar Serviço' : 'Salvar Insumo'}
                    </button>
                  </div>
                </form>
              )}

              {openModal === 'inclusion' && (
                <form onSubmit={handleSaveInclusion} className="space-y-4">
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Tópico de Inclusão / Obrigação</label>
                    <input
                      type="text"
                      required
                      value={incService}
                      onChange={e => setIncService(e.target.value)}
                      placeholder="Ex: Fornecimento de ART de execução"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div className="pt-4 border-t border-slate-150 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenModal(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg transition font-bold cursor-pointer"
                    >
                      Salvar Inclusão
                    </button>
                  </div>
                </form>
              )}

              {openModal === 'exclusion' && (
                <form onSubmit={handleSaveExclusion} className="space-y-4">
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Tópico de Restrição / Exclusão</label>
                    <input
                      type="text"
                      required
                      value={excService}
                      onChange={e => setExcService(e.target.value)}
                      placeholder="Ex: Energia elétrica por conta da contratante"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800"
                    />
                  </div>
                  <div className="pt-4 border-t border-slate-150 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenModal(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition font-bold cursor-pointer"
                    >
                      Salvar Restrição
                    </button>
                  </div>
                </form>
              )}

              {openModal === 'gerenciadora' && (
                <form onSubmit={handleSaveGerenciadora} className="space-y-4">
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Selecionar Fornecedor</label>
                    <select
                      value={modalManagerChoiceSupId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setModalManagerChoiceSupId(val);
                        if (!val) {
                          setModalManagerChoiceJust('');
                        } else if (!modalManagerChoiceJust) {
                          setModalManagerChoiceJust("Fornecedor selecionado por melhor critério de custo-benefício técnico e comercial.");
                        }
                      }}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 font-medium text-xs"
                    >
                      <option value="">Melhor Preço (Automático)</option>
                      {activeQuote.suppliers.map((sup) => (
                        <option key={sup.id} value={sup.id}>
                          {sup.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 font-bold uppercase mb-1">Justificativa / Motivo da Escolha</label>
                    <textarea
                      value={modalManagerChoiceJust}
                      onChange={e => setModalManagerChoiceJust(e.target.value)}
                      placeholder="Informe por que foi selecionado este fornecedor..."
                      required={!!modalManagerChoiceSupId}
                      disabled={!modalManagerChoiceSupId}
                      rows={4}
                      className={`w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 text-xs ${!modalManagerChoiceSupId ? 'opacity-60 bg-slate-50 cursor-not-allowed' : ''}`}
                    />
                    {!modalManagerChoiceSupId && (
                      <p className="text-[10px] text-slate-400 mt-1">
                        A justificativa é habilitada apenas se um fornecedor diferente de "Melhor Preço" for selecionado.
                      </p>
                    )}
                  </div>
                  <div className="pt-4 border-t border-slate-150 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenModal(null)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition font-bold cursor-pointer"
                    >
                      Confirmar Escolha
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
      {modalAcao && (
        <AcaoModal
          {...configModal[modalAcao.tipo]}
          carregando={removerMutation.isPending}
          onConfirmar={executarAcaoModal}
          onFechar={() => setModalAcao(null)}
        />
      )}

      {aprovacaoAberta && (
        <AprovacaoModal
          cotacao={activeQuote}
          onAprovado={(nova) => setActiveQuote(normalize(nova))}
          onClose={() => setAprovacaoAberta(false)}
        />
      )}

      {acaoMestra && (
        <SenhaMestraModal
          titulo={
            acaoMestra.tipo === 'reset'
              ? 'Reiniciar Contador'
              : acaoMestra.tipo === 'excluir'
              ? 'Excluir Cotação'
              : 'Alterar Status Interno'
          }
          descricao={
            acaoMestra.tipo === 'reset'
              ? 'Informe a senha mestra para reiniciar o contador de prazo desta cotação.'
              : acaoMestra.tipo === 'excluir'
              ? 'Esta ação é irreversível. Informe a senha mestra para excluir esta cotação.'
              : `Informe a senha mestra para alterar o status para "${acaoMestra.novoStatus}".`
          }
          onConfirmar={executarComSenhaMestra}
          onFechar={() => setAcaoMestra(null)}
        />
      )}
    </section>
  );
}
