'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { FileText, ClipboardList, Clock, CheckCircle2 } from 'lucide-react';
import { dashboardService } from '@/services/dashboardService';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

function Card({ icon: Icon, label, valor, cor, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center gap-4 text-left w-full transition hover:border-slate-300 hover:shadow-md active:scale-[0.99] cursor-pointer"
      title="Ver registros"
    >
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${cor}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-800 leading-none">{valor}</p>
        <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mt-1">{label}</p>
      </div>
    </button>
  );
}

export default function DashboardPage() {
  const { usuario } = useAuth();
  const router = useRouter();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'resumo'],
    queryFn: () => dashboardService.resumo(),
  });

  if (isLoading) return <LoadingSpinner label="Carregando dashboard..." className="py-20" />;

  const d = data?.data || {};
  const totais = d.totais || {};
  const cot = d.cotacoesPorStatus || {};
  const ctrl = d.controlesPorStatus || {};
  const pendentesCot = (cot['Pendente'] || 0) + (cot['Aguardando Fornecedor'] || 0);
  const aprovadas = (cot['Aprovado'] || 0) + (cot['Aprovado pela Gerenciadora'] || 0);

  return (
    <div className="max-w-6xl mx-auto w-full">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-slate-800 font-display">
          Olá, {usuario?.nome?.split(' ')[0] || 'usuário'} 👋
        </h1>
        <p className="text-sm text-slate-500">Resumo do sistema R2DN.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card icon={FileText} label="Cotações" valor={totais.total_cotacoes ?? 0} cor="bg-slate-100 text-slate-700" onClick={() => router.push('/cotacoes?status=todas')} />
        <Card icon={Clock} label="Cotações pendentes" valor={pendentesCot} cor="bg-amber-50 text-amber-600" onClick={() => router.push('/cotacoes?status=pendentes')} />
        <Card icon={CheckCircle2} label="Cotações aprovadas" valor={aprovadas} cor="bg-emerald-50 text-emerald-600" onClick={() => router.push('/cotacoes?status=aprovadas')} />
        <Card icon={ClipboardList} label="Controles" valor={totais.total_controles ?? 0} cor="bg-sky-50 text-sky-600" onClick={() => router.push('/controles?status=todas')} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-700 mb-3">Cotações por status</h2>
          <StatusList mapa={cot} />
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
          <h2 className="text-sm font-bold text-slate-700 mb-3">Controles por status</h2>
          <StatusList mapa={ctrl} />
        </div>
      </div>
    </div>
  );
}

function StatusList({ mapa }) {
  const entradas = Object.entries(mapa || {});
  if (entradas.length === 0) return <p className="text-xs text-slate-400">Nenhum registro.</p>;
  return (
    <ul className="space-y-2">
      {entradas.map(([status, total]) => (
        <li key={status} className="flex items-center justify-between text-sm">
          <span className="text-slate-600">{status}</span>
          <span className="font-mono font-bold text-slate-800">{total}</span>
        </li>
      ))}
    </ul>
  );
}
