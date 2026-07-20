'use client';

import { FileText } from 'lucide-react';

export default function CotacoesPage() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
      <FileText className="w-12 h-12 mb-3 text-slate-300" />
      <p className="text-sm font-medium">Selecione uma cotação na lista ao lado</p>
      <p className="text-xs">ou crie uma nova pelo botão “Cotação” no topo.</p>
    </div>
  );
}
