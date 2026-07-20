'use client';

import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({ label = 'Carregando...', className = '' }) {
  return (
    <div className={`flex flex-col items-center justify-center gap-3 text-slate-500 ${className}`}>
      <Loader2 className="w-6 h-6 animate-spin" />
      {label && <span className="text-xs font-medium uppercase tracking-wider">{label}</span>}
    </div>
  );
}
