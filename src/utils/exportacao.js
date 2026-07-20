'use client';

// =============================================================
// Utilitários de exportação — portados de ProjetoCRU/src/App.tsx
// (Baixar PNG/PDF do comparativo, Copiar Pendências, Relatório de Vencidos, Texto de e-mail).
// =============================================================

import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { formatDateBR, copyRichTextToClipboard, copyToClipboard } from './formatters';
import { getBusinessDaysAfter, getRemainingDays } from './prazo';

export const SHEET_ID = 'proposal-comparison-sheet';

// Config normalizada (snake_case do backend → valores usados aqui).
function lerConfig(cfg = {}) {
  return {
    prazoCompras: cfg.prazo_compras ?? 3,
    prazoContratos: cfg.prazo_contratos ?? 5,
    dashboardExportFilename: cfg.dashboard_export_filename || '{{NUMERO}} - {{TITULO}} - {{DATA}}',
    emailTemplate: cfg.email_template || '',
  };
}

// Nome de arquivo a partir do template configurável.
export function nomeArquivoExport(cotacao, ext, cfg) {
  const c = lerConfig(cfg);
  const base = c.dashboardExportFilename
    .replace(/\{\{NUMERO\}\}/gi, cotacao.number || '')
    .replace(/\{\{TITULO\}\}/gi, cotacao.title || '')
    .replace(/\{\{DATA\}\}/gi, formatDateBR(cotacao.date || ''));
  // remove caracteres inválidos de nome de arquivo
  return `${base.replace(/[\\/:*?"<>|]/g, '-')}.${ext}`;
}

// Rasteriza o elemento do comparativo (mesma lógica de largura dinâmica do original).
async function rasterizar(element, suppliersCount) {
  const dynamicWidth = 1200 + Math.max(0, suppliersCount - 4) * 165;
  element.classList.add('is-exporting-pdf');
  element.style.setProperty('width', `${dynamicWidth}px`, 'important');
  element.style.setProperty('max-width', `${dynamicWidth}px`, 'important');
  await new Promise((r) => setTimeout(r, 350));
  try {
    const dataUrl = await toJpeg(element, {
      quality: 0.95,
      backgroundColor: '#ffffff',
      width: dynamicWidth,
      pixelRatio: 2,
      style: { transform: 'none' },
    });
    return dataUrl;
  } finally {
    element.classList.remove('is-exporting-pdf');
    element.style.removeProperty('width');
    element.style.removeProperty('max-width');
  }
}

// --- Baixar PNG ---
export async function exportarPNG(element, cotacao, cfg) {
  const dataUrl = await rasterizar(element, cotacao.suppliers?.length || 0);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = nomeArquivoExport(cotacao, 'png', cfg);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// --- Baixar PDF ---
export async function exportarPDF(element, cotacao, cfg) {
  const dataUrl = await rasterizar(element, cotacao.suppliers?.length || 0);
  const tmp = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const props = tmp.getImageProperties(dataUrl);
  const pdf = new jsPDF({
    orientation: props.width > props.height ? 'landscape' : 'portrait',
    unit: 'pt',
    format: [props.width, props.height],
  });
  pdf.addImage(dataUrl, 'JPEG', 0, 0, props.width, props.height);
  pdf.save(nomeArquivoExport(cotacao, 'pdf', cfg));
}

// Texto de status de prazo (dias restantes).
function textoPrazo(remDays) {
  if (remDays === null) return '(Rascunho)';
  if (remDays < 0) return `(Vencido a ${Math.abs(remDays)} ${Math.abs(remDays) === 1 ? 'dia' : 'dias'})`;
  if (remDays === 0) return '(Vence Hoje)';
  return `(${remDays} ${remDays === 1 ? 'dia útil' : 'dias úteis'} até limite)`;
}

// --- Copiar Pendências (resumo textual de cotações + controles em aberto) ---
export async function copiarPendencias(cotacoes = [], controles = [], cfg) {
  const c = lerConfig(cfg);
  const ongoingQuotes = cotacoes.filter((q) =>
    ['Pendente', 'Aguardando Fornecedor', 'Rascunho'].includes(q.status)
  );
  const ongoingControls = controles.filter((ct) =>
    ['Pendente', 'Pendência Fornecedor', 'Rascunho'].includes(ct.status)
  );

  if (ongoingQuotes.length === 0 && ongoingControls.length === 0) {
    return { vazio: true };
  }

  const plain = [];
  const html = [];

  if (ongoingQuotes.length > 0) {
    plain.push('Cotações:');
    html.push('<b>Cotações:</b>');
    ongoingQuotes.forEach((q) => {
      const limitDays =
        q.prazoDias !== undefined && q.prazoDias !== null
          ? q.prazoDias
          : q.formatType === 'Contratos' || q.formatType === 'Serviço'
          ? c.prazoContratos
          : c.prazoCompras;
      const dateForLimit = q.createdAt ? q.createdAt.split('T')[0] : (q.date || '');
      const limitDateStr = getBusinessDaysAfter(dateForLimit, limitDays);
      const remDays =
        q.status === 'Rascunho'
          ? null
          : q.status === 'Aguardando Fornecedor' && q.frozenRemainingDays != null
          ? q.frozenRemainingDays
          : getRemainingDays(q.createdAt || q.date, limitDays);
      const sentFormatted = formatDateBR((q.emailSentAt || q.createdAt || q.date || '').split('T')[0]);
      const line = `${q.number} - Enviada dia ${sentFormatted} - ${q.title} - Data limite ${limitDateStr} ${textoPrazo(remDays)}`;
      plain.push(line);
      html.push(line);
    });
    plain.push('');
    html.push('');
  }

  const tipos = [
    { key: 'Assinatura de contrato', label: 'Assinatura de contrato:' },
    { key: 'Revisão de contrato', label: 'Revisão de contrato:' },
    { key: 'Decisão', label: 'Decisão:' },
    { key: 'Retorno', label: 'Retorno:' },
  ];

  const emitirControle = (ct) => {
    const limit = c.prazoContratos;
    const remDays =
      ct.status === 'Pendência Fornecedor' && ct.frozenRemainingDays != null
        ? ct.frozenRemainingDays
        : ct.status === 'Rascunho'
        ? null
        : getRemainingDays(ct.date, limit);
    const sentFormatted = formatDateBR(ct.date);
    const limitDateStr = getBusinessDaysAfter(ct.date, limit);
    return `Enviada dia ${sentFormatted} - ${ct.title} - Data limite ${limitDateStr} ${textoPrazo(remDays)}`;
  };

  tipos.forEach((tipo) => {
    const items = ongoingControls.filter((ct) => ct.fillType === tipo.key);
    if (items.length > 0) {
      plain.push(tipo.label);
      html.push(`<b>${tipo.label}</b>`);
      items.forEach((ct) => {
        const line = emitirControle(ct);
        plain.push(line);
        html.push(line);
      });
      plain.push('');
      html.push('');
    }
  });

  const outros = ongoingControls.filter((ct) => !tipos.some((t) => t.key === ct.fillType));
  if (outros.length > 0) {
    plain.push('Outros Controles:');
    html.push('<b>Outros Controles:</b>');
    outros.forEach((ct) => {
      const line = emitirControle(ct);
      plain.push(line);
      html.push(line);
    });
  }

  const summaryText = plain.join('\n').trim();
  const htmlText = html.map((l) => (l === '' ? '<br />' : `<div>${l}</div>`)).join('');
  const ok = await copyRichTextToClipboard(summaryText, htmlText);
  return { vazio: false, ok };
}

// --- Relatório de Vencidos (aprovados/concluídos com prazo estourado) → nova aba p/ impressão ---
export function relatorioVencidos(cotacoes = [], cfg) {
  const c = lerConfig(cfg);
  const overdue = cotacoes
    .filter((q) => q.status === 'Aprovado' || q.status === 'Aprovado pela Gerenciadora')
    .map((q) => {
      const limit =
        q.prazoDias !== undefined && q.prazoDias !== null
          ? q.prazoDias
          : q.formatType === 'Contratos' || q.formatType === 'Serviço'
          ? c.prazoContratos
          : c.prazoCompras;
      const rem = getRemainingDays(q.createdAt || q.date, limit);
      return { number: q.number, title: q.title, overdueDays: rem < 0 ? Math.abs(rem) : 0 };
    })
    .filter((x) => x.overdueDays > 0)
    .sort((a, b) => b.overdueDays - a.overdueDays);

  if (overdue.length === 0) return { vazio: true };

  const w = window.open('', '_blank');
  if (!w) return { vazio: false, popupBloqueado: true };

  const rowsHtml = overdue
    .map(
      (item) => `
      <tr>
        <td style="border:1px solid #e2e8f0;padding:10px;font-weight:500;">${item.number}</td>
        <td style="border:1px solid #e2e8f0;padding:10px;">${item.title}</td>
        <td style="border:1px solid #e2e8f0;padding:10px;text-align:center;color:#dc2626;font-weight:bold;">${item.overdueDays} ${item.overdueDays === 1 ? 'dia' : 'dias'}</td>
      </tr>`
    )
    .join('');

  w.document.write(`<!DOCTYPE html><html><head><title>Relatório de Aprovados com Atraso</title>
    <meta charset="utf-8" />
    <style>
      body{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;color:#1e293b;padding:40px;margin:0;background:#fff;}
      .header{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:24px;}
      h1{font-size:20px;margin:0;color:#0f172a;}
      .sub{font-size:12px;color:#64748b;margin-top:4px;}
      table{width:100%;border-collapse:collapse;font-size:13px;margin-top:16px;}
      th{background:#0f172a;color:#fff;text-align:left;padding:10px;border:1px solid #0f172a;}
      @media print{@page{size:portrait;margin:1.2cm;}}
    </style></head><body>
      <div class="header">
        <h1>Relatório de Vencidos (Aprovados / Concluídos)</h1>
        <div class="sub">Gerado em ${new Date().toLocaleDateString('pt-BR')} · ${overdue.length} item(ns) em atraso</div>
      </div>
      <table>
        <thead><tr><th>Número</th><th>Título</th><th style="text-align:center;">Dias de atraso</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
    </body></html>`);
  w.document.close();
  return { vazio: false, popupBloqueado: false };
}

// --- Engine de placeholders {{TAG}} reutilizável (e-mail, cobrança, nomes) ---
export function aplicarTemplate(template, dados = {}) {
  if (!template) return '';
  return template.replace(/\{\{\s*([A-Z0-9_]+)\s*\}\}/gi, (m, tag) => {
    const chave = String(tag).toUpperCase();
    return dados[chave] != null ? String(dados[chave]) : m;
  });
}

// Dados padrão de uma cotação para os placeholders.
function dadosCotacao(cotacao, cfg) {
  return {
    CODIGO_COT: cotacao.number || '',
    NUMERO: cotacao.number || '',
    TITULO: cotacao.title || '',
    NOME_OBRA: cotacao.projectName || '',
    PROJETO: cotacao.projectName || '',
    DISCIPLINA: cotacao.formatType || '',
    CLIENTE: cotacao.clientName || '',
    ENGENHEIRO: cotacao.engineerName || '',
    DATA: formatDateBR(cotacao.date || ''),
    CNO: (cfg && cfg.cno) || '',
  };
}

// --- Relatório de cotações filtradas (Exportar Filtro) → nova aba p/ impressão ---
export function relatorioCotacoesFiltradas(cotacoes = [], cfg) {
  if (!cotacoes.length) return { vazio: true };

  const w = window.open('', '_blank');
  if (!w) return { popupBloqueado: true };

  // total do fornecedor vencedor (menor total > 0) por cotação
  const totalVencedor = (q) => {
    const suppliers = q.suppliers || [];
    let min = Infinity;
    suppliers.forEach((s) => {
      const sub = (q.items || []).reduce(
        (a, it) => a + (Number(it?.quantity) || 0) * (Number(it?.prices?.[s.id]) || 0),
        0
      );
      const t = sub + (Number(s.freight) || 0) + (Number(s.taxes) || 0);
      if (t > 0 && t < min) min = t;
    });
    return min === Infinity ? 0 : min;
  };

  const rows = cotacoes
    .map(
      (q) => `
      <tr>
        <td style="border:1px solid #e2e8f0;padding:8px;font-weight:500;">${q.number || ''}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;">${q.title || ''}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;">${q.clientName || '—'}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:center;">${formatDateBR(q.date || '')}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:center;">${q.status || ''}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:right;font-weight:600;">${formatBRL(totalVencedor(q))}</td>
      </tr>`
    )
    .join('');

  const identidade = cfg?.corporate_identity || cfg?.client_identification || 'RN Gerenciadora';

  w.document.write(`<!DOCTYPE html><html><head><title>Relatório de Cotações</title><meta charset="utf-8" />
    <style>
      body{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;color:#1e293b;padding:40px;margin:0;background:#fff;font-size:13px;}
      .head{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:20px;}
      h1{font-size:18px;margin:0;color:#0f172a;text-transform:uppercase;letter-spacing:1px;}
      .muted{color:#64748b;font-size:11px;}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px;}
      th{background:#0f172a;color:#fff;text-align:left;padding:8px;border:1px solid #0f172a;}
      @media print{@page{size:landscape;margin:1.2cm;}}
    </style></head><body>
      <div class="head">
        <h1>Relatório de Cotações</h1>
        <div class="muted">${identidade} · ${cotacoes.length} cotação(ões) · Gerado em ${new Date().toLocaleDateString('pt-BR')}</div>
      </div>
      <table>
        <thead><tr><th>Número</th><th>Título</th><th>Cliente</th><th style="text-align:center;">Data</th><th style="text-align:center;">Status</th><th style="text-align:right;">Menor total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
    </body></html>`);
  w.document.close();
  return { ok: true };
}

// --- Texto de e-mail (usa email_template com placeholders {{TAG}}) ---
export async function copiarTextoEmail(cotacao, cfg) {
  const c = lerConfig(cfg);
  let texto;
  if (c.emailTemplate) {
    texto = aplicarTemplate(c.emailTemplate, dadosCotacao(cotacao, cfg));
  } else {
    texto = `Prezados,\n\nEncaminho o Quadro Comparativo de Propostas ${cotacao.number || ''}${
      cotacao.title ? ` — ${cotacao.title}` : ''
    }${cotacao.projectName ? `, referente à obra ${cotacao.projectName}` : ''}.\n\nQualquer dúvida, estou à disposição.`;
  }
  const ok = await copyToClipboard(texto);
  return { ok };
}

// --- Pedido de Compra (HTML imprimível do fornecedor aprovado) ---
export function pedidoDeCompra(cotacao, cfg) {
  const suppliers = cotacao.suppliers || [];
  const fornecedorId = cotacao.approvedSupplierId || cotacao.managerChoiceSupplierId || suppliers[0]?.id;
  const fornecedor = suppliers.find((s) => s.id === fornecedorId);
  if (!fornecedor) return { semFornecedor: true };

  const linhas = (cotacao.items || []).map((it) => {
    const preco = Number(it?.prices?.[fornecedor.id]) || 0;
    const qtd = Number(it.quantity) || 0;
    return { descricao: it.description, unidade: it.unit, quantidade: qtd, unitario: preco, total: qtd * preco };
  });
  const subtotal = linhas.reduce((a, l) => a + l.total, 0);
  const total = subtotal + (Number(fornecedor.freight) || 0) + (Number(fornecedor.taxes) || 0);

  const w = window.open('', '_blank');
  if (!w) return { popupBloqueado: true };

  const identidade = cfg?.corporate_identity || cfg?.client_identification || 'RN Gerenciadora';
  const info1 = cfg?.supplier_info_text_1 || '';
  const info2 = cfg?.supplier_info_text_2 || '';
  const cno = cfg?.cno ? `CNO: ${cfg.cno}` : '';
  const titulo = aplicarTemplate(cfg?.purchase_order_filename || 'Pedido de Compras - {{FORNECEDOR}} - {{NUMERO}}', {
    ...dadosCotacao(cotacao, cfg),
    FORNECEDOR: fornecedor.name || '',
  });

  const linhasHtml = linhas
    .map(
      (l) => `
      <tr>
        <td style="border:1px solid #e2e8f0;padding:8px;">${l.descricao || ''}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:center;">${l.unidade || ''}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:right;">${l.quantidade}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:right;">${formatBRL(l.unitario)}</td>
        <td style="border:1px solid #e2e8f0;padding:8px;text-align:right;font-weight:600;">${formatBRL(l.total)}</td>
      </tr>`
    )
    .join('');

  w.document.write(`<!DOCTYPE html><html><head><title>${titulo}</title><meta charset="utf-8" />
    <style>
      body{font-family:'Inter',ui-sans-serif,system-ui,sans-serif;color:#1e293b;padding:40px;margin:0;background:#fff;font-size:13px;}
      .head{border-bottom:2px solid #0f172a;padding-bottom:12px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:flex-end;}
      h1{font-size:18px;margin:0;color:#0f172a;text-transform:uppercase;letter-spacing:1px;}
      .muted{color:#64748b;font-size:11px;}
      .box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;margin-bottom:16px;}
      table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px;}
      th{background:#0f172a;color:#fff;text-align:left;padding:8px;border:1px solid #0f172a;}
      .tot{text-align:right;margin-top:12px;font-size:13px;}
      .tot strong{font-size:16px;}
      .info{white-space:pre-wrap;font-size:11px;color:#475569;margin-top:16px;border-top:1px dashed #cbd5e1;padding-top:10px;}
      @media print{@page{size:portrait;margin:1.2cm;}}
    </style></head><body>
      <div class="head">
        <div><h1>Pedido de Compra</h1><div class="muted">${identidade} ${cno ? '· ' + cno : ''}</div></div>
        <div class="muted" style="text-align:right;">Nº ${cotacao.number || ''}<br/>${formatDateBR(cotacao.date || '')}</div>
      </div>
      <div class="box">
        <strong>Fornecedor:</strong> ${fornecedor.name || ''}${fornecedor.contato ? ' · ' + fornecedor.contato : ''}<br/>
        <span class="muted">Cond. pagamento: ${fornecedor.paymentTerm || '—'} · Projeto: ${cotacao.projectName || '—'} · Cliente: ${cotacao.clientName || '—'}</span>
      </div>
      <table>
        <thead><tr><th>Descrição</th><th style="text-align:center;">Un.</th><th style="text-align:right;">Qtd.</th><th style="text-align:right;">Unitário</th><th style="text-align:right;">Total</th></tr></thead>
        <tbody>${linhasHtml}</tbody>
      </table>
      <div class="tot">
        Subtotal: ${formatBRL(subtotal)} · Frete: ${formatBRL(fornecedor.freight)} · Impostos: ${formatBRL(fornecedor.taxes)}<br/>
        <strong>Total: ${formatBRL(total)}</strong>
      </div>
      ${info1 || info2 ? `<div class="info">${info1}${info1 && info2 ? '\n\n' : ''}${info2}</div>` : ''}
      <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
    </body></html>`);
  w.document.close();
  return { ok: true };
}
