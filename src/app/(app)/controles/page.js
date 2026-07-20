'use client';

import { ClipboardList } from 'lucide-react';

export default function ControlesPage() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center text-slate-400">
      <ClipboardList className="w-12 h-12 mb-3 text-slate-300" />
      <p className="text-sm font-medium">Selecione um controle na lista ao lado</p>
      <p className="text-xs">ou crie um novo pelo botão “Controle” no topo.</p>
    </div>
  );
}
