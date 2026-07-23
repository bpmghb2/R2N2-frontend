'use client';

import { Fragment, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  LabelList,
} from 'recharts';
import { Star, CheckCircle2, Sparkles, TrendingDown } from 'lucide-react';
import { configuracoesService } from '@/services/configuracoesService';
import { formatBRL, formatNumberBR, formatDateBR } from '@/utils/formatters';
import { getBusinessDaysAfter } from '@/utils/prazo';
import { SHEET_ID } from '@/utils/exportacao';

// Quadro Comparativo de Propostas — folha exportável (PDF/PNG), fiel ao ProjetoCRU.
function subtotal(cotacao, supplierId) {
  return (cotacao.items || []).reduce((acc, it) => {
    const p = it?.prices?.[supplierId];
    return acc + (Number(it?.quantity) || 0) * (Number(p) || 0);
  }, 0);
}
function totalFornecedor(cotacao, s) {
  if (!s) return 0;
  return subtotal(cotacao, s.id) + (Number(s.freight) || 0) + (Number(s.taxes) || 0);
}

export default function ComparativoView({ cotacao }) {
  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const cfg = cfgResp?.data || {};
  const sortByCheapest = !!cfg.sort_by_cheapest;
  const hideChart = !!cfg.hide_total_costs_chart;
  const prazoCompras = cfg.prazo_compras ?? 3;
  const prazoContratos = cfg.prazo_contratos ?? 5;
  const logo = cfg.logo_url || '/logo.png';

  const suppliers = cotacao.suppliers || [];
  const items = cotacao.items || [];
  const inclusions = cotacao.inclusions || [];
  const exclusions = cotacao.exclusions || [];

  const sorted = useMemo(() => {
    if (!sortByCheapest) return suppliers;
    return [...suppliers].sort((a, b) => {
      const ta = totalFornecedor(cotacao, a);
      const tb = totalFornecedor(cotacao, b);
      if (ta === 0 && tb > 0) return 1;
      if (tb === 0 && ta > 0) return -1;
      return ta - tb;
    });
  }, [suppliers, sortByCheapest, cotacao]);

  // Vencedor (menor total > 0) e segundo colocado (para economia).
  const { winner, winnerTotal, second, secondTotal } = useMemo(() => {
    const totais = suppliers
      .map((s) => ({ s, t: totalFornecedor(cotacao, s) }))
      .filter((x) => x.t > 0)
      .sort((a, b) => a.t - b.t);
    return {
      winner: totais[0]?.s || null,
      winnerTotal: totais[0]?.t || 0,
      second: totais[1]?.s || null,
      secondTotal: totais[1]?.t || 0,
    };
  }, [suppliers, cotacao]);

  const absoluteEconomy = second ? secondTotal - winnerTotal : 0;
  const percentEconomy = second && secondTotal > 0 ? (absoluteEconomy / secondTotal) * 100 : 0;

  const limite =
    cotacao.prazoDias != null
      ? cotacao.prazoDias
      : cotacao.formatType === 'Contratos' || cotacao.formatType === 'Serviço'
      ? prazoContratos
      : prazoCompras;
  const dataLimite = cotacao.date ? getBusinessDaysAfter(cotacao.date, limite) : '—';

  const recomendado = cotacao.managerChoiceSupplierId
    ? suppliers.find((s) => s.id === cotacao.managerChoiceSupplierId)
    : winner;
  const isDefaultChoice = !cotacao.managerChoiceSupplierId;
  const justificativa = isDefaultChoice
    ? 'Fornecedor escolhido sem ressalvas, por apresentar o melhor preço no quadro de concorrência.'
    : cotacao.managerChoiceJustification || 'Sem justificativa preenchida.';

  const aprovado = cotacao.status === 'Aprovado' || cotacao.status === 'Aprovado pela Gerenciadora';
  const compradoSup = cotacao.approvedSupplierId ? suppliers.find((s) => s.id === cotacao.approvedSupplierId) : null;

  const temFrete = sorted.some((s) => (Number(s.freight) || 0) > 0);
  const temImpostos = sorted.some((s) => (Number(s.taxes) || 0) > 0);
  const dadosGrafico = sorted.map((s) => ({ name: s.name, Total: totalFornecedor(cotacao, s), isWinner: winner?.id === s.id }));

  return (
    <div id={SHEET_ID} className="printable-area bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-8 space-y-8 relative overflow-hidden">
      {/* HEADER / BRANDING */}
      <div className="flex flex-col md:flex-row items-start justify-between gap-4 pb-6 border-b border-slate-200">
        <img src={logo} alt="Logo" className="object-contain h-24 md:h-32" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = 'none')} />
        <div className="text-right flex flex-col items-end w-full md:w-auto">
          <div className="bg-slate-50 font-mono text-slate-800 px-3 py-1 rounded border border-slate-200 font-bold text-xs inline-block">
            Código: {cotacao.number}
          </div>
          <span className="text-[10px] text-slate-400 mt-1.5 font-mono">Criado em: {cotacao.date}</span>
        </div>
      </div>

      {/* TÍTULO */}
      <div className="text-center py-2.5 border-t border-b border-slate-200 my-4">
        <h2 className="font-display font-medium text-slate-900 text-lg tracking-wider uppercase">QUADRO COMPARATIVO DE PROPOSTAS</h2>
        <p className="font-mono text-[10.5px] text-slate-500 font-semibold tracking-wider uppercase mt-1">DISCIPLINA: {cotacao.title}</p>
      </div>

      {/* METADADOS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
        <div>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-0.5">Projeto / Obra</span>
          <strong className="text-slate-800 font-semibold">{cfg.default_project_name || cotacao.projectName || '—'}</strong>
        </div>
        <div>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-0.5">Cliente</span>
          <strong className="text-slate-800 font-semibold">{cfg.client_identification || cotacao.clientName || '—'}</strong>
        </div>
        <div>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-0.5">Data limite para resposta</span>
          <strong className="text-slate-800 font-semibold">{dataLimite}</strong>
        </div>
      </div>

      {/* ESCOLHA DA GERENCIADORA */}
      {suppliers.length > 0 && (
        <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
          <div className="flex items-center gap-1.5 text-slate-700 font-bold text-[10px] uppercase tracking-wider">
            <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
            <span>Escolha da Gerenciadora</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div className="md:col-span-1">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-0.5">Fornecedor Escolhido</span>
              <strong className="text-slate-800 font-bold text-sm">
                {recomendado ? recomendado.name : 'Nenhum'}
                {isDefaultChoice && recomendado && <span className="text-amber-600 font-medium text-[10px] ml-1.5">(Melhor Preço)</span>}
              </strong>
            </div>
            <div className="md:col-span-2">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-0.5">Justificativa / Qualificação</span>
              <p className="text-slate-600 leading-relaxed text-[11.5px]">{justificativa}</p>
            </div>
          </div>
        </div>
      )}

      {/* RESULTADO DA APROVAÇÃO */}
      {aprovado && (
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 text-xs space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-[10px] uppercase tracking-wider text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{cotacao.status === 'Aprovado pela Gerenciadora' ? 'Aprovado pela Gerenciadora' : 'Aprovação & Compra Realizada'}</span>
          </div>
          <div className="pt-1">
            <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block mb-0.5">Fornecedor Comprado</span>
            <strong className="text-emerald-800 font-bold text-sm">{compradoSup ? compradoSup.name : '—'}</strong>
            {cotacao.approvalDate && <span className="block text-[10px] text-slate-500 mt-0.5 font-medium">Data: {formatDateBR(cotacao.approvalDate)}</span>}
          </div>
        </div>
      )}

      {suppliers.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-slate-400 text-xs italic">
          Adicione fornecedores e preços na aba Preenchimento para ver o comparativo.
        </div>
      ) : (
        <>
          {/* DASHBOARD: KPIs (Vencedor + Economia) + Gráfico */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-1 flex flex-col gap-4">
              {/* Vencedor */}
              <div className="bg-slate-900 text-white rounded-xl p-4 space-y-2 border border-slate-950 flex-1 flex flex-col justify-center min-h-[140px]">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] uppercase font-bold tracking-widest text-slate-400">Vencedor</span>
                  <Sparkles className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold truncate text-slate-100">{winner ? winner.name : 'Nenhum fornecedor'}</h4>
                  <p className="font-mono text-lg font-black tracking-tight text-white">{winner ? formatBRL(winnerTotal) : 'R$ 0,00'}</p>
                </div>
                <span className="text-[9px] block text-slate-400 leading-relaxed font-mono">
                  Soma total ponderada considerando preços unitários, fretes e taxas.
                </span>
              </div>

              {/* Economia s/ 2º colocado */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 flex-1 flex flex-col justify-center min-h-[140px]">
                <div className="flex items-center justify-between">
                  <span className="text-[9.5px] uppercase font-bold tracking-widest text-slate-500">Economia s/ 2º Colocado</span>
                  <TrendingDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </div>
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-slate-800">
                    {winner && second ? `${percentEconomy.toFixed(1)}% mais econômico` : 'Comparação indisponível'}
                  </h4>
                  <p className="font-mono text-lg font-black tracking-tight text-slate-800">
                    {winner && second ? formatBRL(absoluteEconomy) : 'R$ 0,00'}
                  </p>
                </div>
                <span className="text-[9px] block text-slate-500 leading-relaxed font-mono">
                  Diferença monetária absoluta apurada em relação à segunda colocação.
                </span>
              </div>
            </div>

            {/* Gráfico */}
            <div className="lg:col-span-2">
              {!hideChart ? (
                <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4 h-full flex flex-col">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Comparativo de Custos Totais</h3>
                  <div className="flex-1 w-full text-xs font-mono min-h-[220px]">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={0}>
                      <BarChart data={dadosGrafico} margin={{ top: 25, right: 10, left: 20, bottom: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 10 }} dy={10} />
                        <YAxis
                          tickFormatter={(value) => `R$ ${(value / 1000).toFixed(0)}k`}
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: '#64748b', fontSize: 10 }}
                          dx={-10}
                          domain={[0, (dataMax) => (dataMax === 0 ? 1000 : dataMax * 1.15)]}
                        />
                        <Tooltip
                          cursor={{ fill: '#f8fafc' }}
                          formatter={(value) => [formatBRL(value), 'Custo Total']}
                          contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '11px', fontWeight: 'bold' }}
                        />
                        <Bar dataKey="Total" radius={[4, 4, 0, 0]} maxBarSize={60} isAnimationActive={false}>
                          {dadosGrafico.map((d, i) => (
                            <Cell key={`c-${i}`} fill={d.isWinner ? '#0f172a' : '#cbd5e1'} />
                          ))}
                          <LabelList
                            dataKey="Total"
                            position="top"
                            formatter={(val) => formatBRL(val)}
                            style={{ fill: '#334155', fontSize: 9, fontWeight: 'bold', fontFamily: 'monospace' }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 flex items-center justify-center h-full text-slate-400 text-xs italic">
                  Comparativo de custos totais não disponível ou oculto.
                </div>
              )}
            </div>
          </div>

          {/* TABELA MESTRE */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
            <table className="w-full text-left border-collapse text-xs select-text">
              <thead>
                <tr className="bg-slate-900 text-white font-mono uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-3 text-center border-r border-slate-800 w-12">Nº</th>
                  <th className="py-3 px-4 border-r border-slate-800 min-w-[200px]">
                    {cotacao.formatType === 'Serviço' ? 'Descrição do Serviço' : 'Descrição do Insumo'}
                  </th>
                  <th className="py-3 px-3 text-center border-r border-slate-800 w-16">Und.</th>
                  <th className="py-3 px-3 text-center border-r border-slate-800 w-16">Qtd.</th>
                  {sorted.map((sup) => (
                    <th key={sup.id} colSpan={2} className="py-3 px-3 border-r border-slate-800 text-center min-w-[150px]">
                      <div className="flex flex-col items-center justify-center">
                        <span className="text-white font-bold text-center px-1 font-sans text-xs">{sup.name}</span>
                        <span className="text-slate-400 font-normal text-center px-1 text-[9px] lowercase tracking-wider mt-0.5">
                          {sup.contact || 'sem contato'}
                        </span>
                      </div>
                    </th>
                  ))}
                </tr>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[9.5px] font-mono uppercase tracking-wider">
                  <th className="py-2 px-3 border-r border-slate-200"></th>
                  <th className="py-2 px-4 border-r border-slate-200"></th>
                  <th className="py-2 px-3 border-r border-slate-200"></th>
                  <th className="py-2 px-3 border-r border-slate-200"></th>
                  {sorted.map((s) => (
                    <Fragment key={s.id}>
                      <th className="py-2 px-2 border-r border-slate-200 text-center w-[100px]">Unitário (R$)</th>
                      <th className="py-2 px-2 border-r border-slate-200 text-center w-[110px]">Total (R$)</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={4 + sorted.length * 2} className="py-6 text-center text-slate-400">
                      Nenhum serviço ou item adicionado.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/40 text-slate-700">
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-medium text-slate-400 bg-slate-50/50">{item.number}</td>
                      <td className="py-2.5 px-4 border-r border-slate-200 font-medium text-slate-800 text-xs">{item.description || '-'}</td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center font-medium text-slate-500">{item.unit || '-'}</td>
                      <td className="py-2.5 px-3 border-r border-slate-200 text-center font-medium font-mono text-slate-600">{formatNumberBR(item.quantity)}</td>
                      {sorted.map((sup) => {
                        const unitPrice = item.prices?.[sup.id];
                        const itemTotalVal = (Number(item.quantity) || 0) * (Number(unitPrice) || 0);
                        return (
                          <Fragment key={sup.id}>
                            <td className="py-2 px-2 border-r border-slate-200 text-center">
                              <div className="flex items-center gap-1 justify-center">
                                <span className="text-[9.5px] text-slate-400 font-mono">R$</span>
                                <span className="font-mono font-semibold text-slate-700">
                                  {unitPrice !== undefined && unitPrice !== null ? formatNumberBR(unitPrice) : '0,00'}
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-semibold text-slate-600">
                              <span className="text-[11px]">{formatBRL(itemTotalVal)}</span>
                            </td>
                          </Fragment>
                        );
                      })}
                    </tr>
                  ))
                )}

                {temFrete && (
                  <tr className="bg-slate-50/60 text-slate-600 font-medium select-none text-[9.5px] uppercase tracking-wider">
                    <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-400">F</td>
                    <td className="py-2.5 px-4 border-r border-slate-200" colSpan={3}>Custo de Frete Terrestre / Transportadora</td>
                    {sorted.map((sup) => (
                      <Fragment key={sup.id}>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-[9px] text-slate-400 font-mono">fixo</td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono">
                          <span className="text-[9px] text-slate-400">R$ </span>
                          <span className="font-mono font-bold text-slate-800">{sup.freight ? formatNumberBR(sup.freight) : '0,00'}</span>
                        </td>
                      </Fragment>
                    ))}
                  </tr>
                )}

                {temImpostos && (
                  <tr className="bg-slate-50/60 text-slate-600 font-medium select-none text-[9.5px] uppercase tracking-wider">
                    <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-400">I</td>
                    <td className="py-2.5 px-4 border-r border-slate-200" colSpan={3}>Encargos e Impostos Adicionais Declarados</td>
                    {sorted.map((sup) => (
                      <Fragment key={sup.id}>
                        <td className="py-2.5 px-2 border-r border-slate-200 text-center text-[9px] text-slate-400 font-mono">fixo</td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-right font-mono">
                          <span className="text-[9px] text-slate-400">R$ </span>
                          <span className="font-mono font-bold text-slate-800">{sup.taxes ? formatNumberBR(sup.taxes) : '0,00'}</span>
                        </td>
                      </Fragment>
                    ))}
                  </tr>
                )}

                {/* Prazo de pagamento */}
                <tr className="bg-slate-50/60 text-slate-600 font-medium select-none text-[9.5px] uppercase tracking-wider">
                  <td className="py-2.5 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-400">P</td>
                  <td className="py-2.5 px-4 border-r border-slate-200" colSpan={3}>Condições de Faturamento / Prazo de Pagamento</td>
                  {sorted.map((sup) => (
                    <td key={sup.id} className="py-2.5 px-2 border-r border-slate-200 text-center" colSpan={2}>
                      <span className="font-bold text-slate-800 font-mono text-xs">{sup.paymentTerm || '—'}</span>
                    </td>
                  ))}
                </tr>

                {/* Orçamento total */}
                <tr className="bg-slate-900 text-white font-mono uppercase text-xs">
                  <td colSpan={4} className="py-3 px-4 font-bold tracking-wider text-right border-r border-slate-800">
                    ORÇAMENTO TOTAL{temFrete || temImpostos ? ' (Subtotal + Frete + Impostos)' : ''}
                  </td>
                  {sorted.map((sup) => {
                    const isWinner = winner?.id === sup.id;
                    return (
                      <td key={sup.id} colSpan={2} className={`py-3 px-3 text-right font-bold border-r border-slate-800 ${isWinner ? 'text-white font-extrabold' : 'text-slate-200'}`}>
                        {formatBRL(totalFornecedor(cotacao, sup))}
                      </td>
                    );
                  })}
                </tr>

                {/* Variação sobre o ganhador */}
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-mono text-[9px] uppercase tracking-wider">
                  <td colSpan={4} className="py-2 px-4 font-bold text-right border-r border-slate-200">Var. de Preço sobre o Ganhador (R$)</td>
                  {sorted.map((sup) => {
                    const t = totalFornecedor(cotacao, sup);
                    const isWinner = winner?.id === sup.id;
                    let variance;
                    if (isWinner) variance = 'Ganhador (—)';
                    else if (winnerTotal > 0 && t > 0) variance = `+${(((t - winnerTotal) / winnerTotal) * 100).toFixed(1)}%`;
                    else variance = 'N/A';
                    return (
                      <td key={sup.id} colSpan={2} className={`py-2 px-3 text-right font-bold border-r border-slate-200 ${isWinner ? 'text-emerald-700 bg-emerald-50/30' : 'text-slate-500'}`}>
                        {variance}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>

          {/* INCLUSÕES & EXCLUSÕES */}
          {(inclusions.length > 0 || exclusions.length > 0) && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pt-4">
              {inclusions.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="bg-slate-50 border-b border-slate-200 text-slate-800 font-mono text-[9.5px] uppercase tracking-wider px-4 py-2.5 flex items-center justify-between font-bold">
                    <span>O que está incluso</span>
                    <span className="text-[9px] text-slate-400 font-normal">Controle de Adições</span>
                  </div>
                  <div className="p-3 bg-slate-50/20">
                    <table className="w-full text-left text-xs text-slate-700 select-text">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-400 font-mono text-[9px] uppercase tracking-wider">
                          <th className="py-1 px-2 w-[35px] text-center">Nº</th>
                          <th className="py-1 px-2">Tópico de Inclusão</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-medium">
                        {inclusions.map((inc) => (
                          <tr key={inc.id} className="text-xs">
                            <td className="py-2 px-2 text-center font-mono text-slate-400">{inc.number}</td>
                            <td className="py-1 px-2 font-bold text-slate-800">{inc.service || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {exclusions.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <div className="bg-slate-50 border-b border-slate-200 text-slate-800 font-mono text-[9.5px] uppercase tracking-wider px-4 py-2.5 flex items-center justify-between font-bold">
                    <span>O que não está incluso / Restrições</span>
                    <span className="text-[9px] text-slate-400 font-normal">Condições &amp; Exclusões</span>
                  </div>
                  <div className="p-3 bg-slate-50/20">
                    <table className="w-full text-left text-xs text-slate-700 select-text">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-400 font-mono text-[9px] uppercase tracking-wider">
                          <th className="py-1 px-2 w-[35px] text-center">Nº</th>
                          <th className="py-1 px-2">Tópico de Exclusão ou Restrição</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-medium">
                        {exclusions.map((exc) => (
                          <tr key={exc.id} className="text-xs">
                            <td className="py-2 px-2 text-center font-mono text-slate-400">{exc.number}</td>
                            <td className="py-1 px-2 font-bold text-slate-800">{exc.service || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
