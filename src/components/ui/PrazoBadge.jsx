'use client';

import { Clock, Pause } from 'lucide-react';

// dias > 0 success · 0 warning · < 0 error · pausado info (Roadmap 5.5).
export default function PrazoBadge({ dias, pausado = false }) {
  if (pausado) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border bg-sky-50 text-sky-700 border-sky-200">
        <Pause className="w-3 h-3" /> Pausado
      </span>
    );
  }
  let cls = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (dias === 0) cls = 'bg-amber-50 text-amber-700 border-amber-200';
  else if (dias < 0) cls = 'bg-rose-50 text-rose-700 border-rose-200';
  const label = dias < 0 ? `${Math.abs(dias)}d atraso` : `${dias}d`;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}
    >
      <Clock className="w-3 h-3" /> {label}
    </span>
  );
}
