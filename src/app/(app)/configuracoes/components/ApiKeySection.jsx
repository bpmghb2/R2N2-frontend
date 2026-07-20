'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound, RefreshCw, Copy, Eye, EyeOff } from 'lucide-react';
import { configuracoesService } from '@/services/configuracoesService';
import { copyToClipboard } from '@/utils/formatters';

// Chave de API (BearerAuth) para consumo externo da API v1.
export default function ApiKeySection() {
  const qc = useQueryClient();
  const [revelar, setRevelar] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['configuracoes', 'api-key'],
    queryFn: () => configuracoesService.obterApiKey(),
  });
  const apiKey = data?.data?.apiKey || '';

  const gerar = useMutation({
    mutationFn: () => configuracoesService.gerarApiKey(),
    onSuccess: (res) => {
      toast.success('Nova chave gerada. A chave anterior deixou de funcionar.');
      qc.setQueryData(['configuracoes', 'api-key'], res);
      setRevelar(true);
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao gerar a chave.'),
  });

  const copiar = async () => {
    if (!apiKey) return;
    const ok = await copyToClipboard(apiKey);
    ok ? toast.success('Chave copiada!') : toast.error('Não foi possível copiar.');
  };

  const mascarada = apiKey ? `${apiKey.slice(0, 9)}${'•'.repeat(24)}${apiKey.slice(-4)}` : '';

  return (
    <div className="bg-gradient-to-r from-[#0B192C] to-[#1E2E46] p-5 rounded-xl text-white space-y-3.5 border border-slate-800 shadow-md">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-emerald-500/20 rounded-lg border border-emerald-500/30">
          <KeyRound className="w-5 h-5 text-emerald-400" />
        </div>
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">Chave de API (BearerAuth)</h4>
          <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
            Chave estática para outras plataformas consumirem a <strong>API v1</strong> (consultar/inativar usuários)
            e para autorizar no <strong>Swagger</strong>. Envie como header{' '}
            <code className="font-mono bg-black/30 px-1 rounded">Authorization: Bearer &lt;chave&gt;</code>.
            Gerar uma nova chave <strong>invalida</strong> a anterior.
          </p>
        </div>
      </div>

      {/* Campo da chave */}
      <div className="flex items-center gap-2">
        <div className="flex-1 font-mono text-[11px] bg-black/30 border border-[#2E3F59]/80 rounded-lg px-3 py-2.5 truncate">
          {isLoading ? 'Carregando...' : apiKey ? (revelar ? apiKey : mascarada) : 'Nenhuma chave gerada ainda.'}
        </div>
        {apiKey && (
          <>
            <button
              onClick={() => setRevelar((v) => !v)}
              className="p-2.5 rounded-lg bg-[#1E2E46]/80 hover:bg-[#1E2E46] border border-[#2E3F59]/80 transition"
              title={revelar ? 'Ocultar' : 'Revelar'}
            >
              {revelar ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              onClick={copiar}
              className="p-2.5 rounded-lg bg-[#1E2E46]/80 hover:bg-[#1E2E46] border border-[#2E3F59]/80 transition"
              title="Copiar"
            >
              <Copy className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
        <button
          onClick={() => gerar.mutate()}
          disabled={gerar.isPending}
          className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-xs px-4 py-3 rounded-xl transition flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
        >
          <RefreshCw className={`w-4 h-4 ${gerar.isPending ? 'animate-spin' : ''}`} />
          <span>{apiKey ? 'Gerar nova chave' : 'Gerar chave'}</span>
        </button>
        <span className="text-[10px] text-slate-400 font-mono">Guarde a chave em local seguro — ela dá acesso à API.</span>
      </div>
    </div>
  );
}
