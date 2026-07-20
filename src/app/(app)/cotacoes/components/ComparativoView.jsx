'use client';

import { useMemo } from 'react';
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
import { Star } from 'lucide-react';
import { configuracoesService } from '@/services/configuracoesService';
import { formatBRL, formatNumberBR } from '@/utils/formatters';
import { SHEET_ID } from '@/utils/exportacao';

// Comparativo de custos por fornecedor — portado de App.tsx (aba "Comparativo").
// Total do fornecedor = Σ(quantidade × preço[fornecedor]) + frete + impostos.

function subtotalFornecedor(cotacao, supplierId) {
  return (cotacao.items || []).reduce((acc, it) => {
    const preco = it?.prices?.[supplierId];
    const qtd = Number(it?.quantity) || 0;
    return acc + qtd * (Number(preco) || 0);
  }, 0);
}

function totalFornecedor(cotacao, supplier) {
  if (!supplier) return 0;
  return subtotalFornecedor(cotacao, supplier.id) + (Number(supplier.freight) || 0) + (Number(supplier.taxes) || 0);
}

export default function ComparativoView({ cotacao }) {
  const { data: cfgResp } = useQuery({
    queryKey: ['configuracoes'],
    queryFn: () => configuracoesService.obter(),
  });
  const cfg = cfgResp?.data || {};
  const sortByCheapest = !!cfg.sort_by_cheapest;
  const hideChart = !!cfg.hide_total_costs_chart;

  const suppliers = cotacao.suppliers || [];
  const items = cotacao.items || [];

  // Fornecedores ordenados (opcionalmente pelo mais barato).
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

  // Vencedor: menor total > 0.
  const winner = useMemo(() => {
    let min = Infinity;
    let w = null;
    suppliers.forEach((s) => {
      const t = totalFornecedor(cotacao, s);
      if (t > 0 && t < min) {
        min = t;
        w = s;
      }
    });
    return w;
  }, [suppliers, cotacao]);

  // Contagem de itens em que cada fornecedor teve o menor preço.
  const menorPorItem = useMemo(() => {
    const counts = {};
    suppliers.forEach((s) => (counts[s.id] = 0));
    items.forEach((item) => {
      let min = Infinity;
      let ids = [];
      suppliers.forEach((s) => {
        const p = item?.prices?.[s.id];
        if (p != null && Number(p) > 0) {
          if (Number(p) < min) {
            min = Number(p);
            ids = [s.id];
          } else if (Number(p) === min) {
            ids.push(s.id);
          }
        }
      });
      ids.forEach((id) => (counts[id] += 1));
    });
    return counts;
  }, [suppliers, items]);

  const dadosGrafico = sorted.map((s) => ({
    name: s.name,
    Total: totalFornecedor(cotacao, s),
    isWinner: winner?.id === s.id,
  }));

  if (suppliers.length === 0) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 flex items-center justify-center text-slate-400 text-xs italic">
        Adicione fornecedores e preços na aba Preenchimento para ver o comparativo.
      </div>
    );
  }

  return (
    <div id={SHEET_ID} className="space-y-5">
      {/* Gráfico de custos totais */}
      {!hideChart ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4 flex flex-col">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">Comparativo de Custos Totais</h3>
          </div>
          <div className="w-full text-xs font-mono min-h-[260px] h-[300px]">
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
                  {dadosGrafico.map((d, index) => (
                    <Cell key={`cell-${index}`} fill={d.isWinner ? '#0f172a' : '#cbd5e1'} />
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
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 flex items-center justify-center text-slate-400 text-xs italic">
          Comparativo de custos totais não disponível ou oculto.
        </div>
      )}

      {/* Tabela comparativa mestre */}
      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white no-scrollbar">
        <table className="w-full text-left border-collapse text-xs select-text min-w-[720px]">
          <thead>
            <tr className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2 font-semibold">#</th>
              <th className="px-3 py-2 font-semibold">Descrição</th>
              <th className="px-3 py-2 font-semibold text-center">Un.</th>
              <th className="px-3 py-2 font-semibold text-right">Qtd.</th>
              {sorted.map((s) => (
                <th key={s.id} className="px-3 py-2 font-semibold text-right whitespace-nowrap">
                  <span className="inline-flex items-center gap-1 justify-end">
                    {winner?.id === s.id && <Star className="w-3 h-3 text-slate-900 fill-slate-900" />}
                    {s.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((it) => (
              <tr key={it.id}>
                <td className="px-3 py-2 text-slate-400 font-mono">{it.number}</td>
                <td className="px-3 py-2 text-slate-700">{it.description}</td>
                <td className="px-3 py-2 text-center text-slate-500">{it.unit}</td>
                <td className="px-3 py-2 text-right text-slate-500">{formatNumberBR(it.quantity)}</td>
                {sorted.map((s) => {
                  const p = it.prices?.[s.id];
                  return (
                    <td key={s.id} className="px-3 py-2 text-right text-slate-700 font-mono">
                      {p != null ? formatBRL(p) : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={4 + sorted.length} className="px-3 py-6 text-center text-slate-400 italic">
                  Nenhum item cadastrado.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 border-t-2 border-slate-200 font-bold text-slate-800">
              <td className="px-3 py-2" colSpan={4}>
                Frete + Impostos + Total
              </td>
              {sorted.map((s) => (
                <td key={s.id} className="px-3 py-2 text-right font-mono">
                  <div className="text-[10px] font-normal text-slate-400">
                    Frete {formatBRL(s.freight)} · Imp. {formatBRL(s.taxes)}
                  </div>
                  <div className={winner?.id === s.id ? 'text-slate-900' : 'text-slate-700'}>
                    {formatBRL(totalFornecedor(cotacao, s))}
                  </div>
                  <div className="text-[10px] font-normal text-slate-400">
                    {menorPorItem[s.id] || 0} {menorPorItem[s.id] === 1 ? 'menor preço' : 'menores preços'}
                  </div>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      {winner && (
        <div className="text-[11px] text-slate-500">
          Menor custo total: <span className="font-semibold text-slate-800">{winner.name}</span> ·{' '}
          <span className="font-mono">{formatBRL(totalFornecedor(cotacao, winner))}</span>
        </div>
      )}
    </div>
  );
}
