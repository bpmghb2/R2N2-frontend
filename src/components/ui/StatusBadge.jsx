'use client';

// Mapa status → estilo (espelha a semântica de cores do Roadmap 5.5).
const MAPA = {
  Rascunho: 'bg-slate-100 text-slate-600 border-slate-200',
  Pendente: 'bg-amber-50 text-amber-700 border-amber-200',
  'Aguardando Fornecedor': 'bg-sky-50 text-sky-700 border-sky-200',
  'Pendência Fornecedor': 'bg-sky-50 text-sky-700 border-sky-200',
  'Em Andamento': 'bg-sky-50 text-sky-700 border-sky-200',
  Aprovado: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Aprovado pela Gerenciadora': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Concluído: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Recusado: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelado: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function StatusBadge({ status }) {
  const cls = MAPA[status] || 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}
    >
      {status}
    </span>
  );
}
