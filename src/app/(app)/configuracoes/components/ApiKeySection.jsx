'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound, RefreshCw, Copy, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { configuracoesService } from '@/services/configuracoesService';
import { copyToClipboard } from '@/utils/formatters';

// Chave de API (BearerAuth) + Senha Mestra (confirmação de status sensíveis).
export default function ApiKeySection() {
  const qc = useQueryClient();
  const [revelar, setRevelar] = useState(false);
  const [novaMestra, setNovaMestra] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['configuracoes', 'api-key'],
    queryFn: () => configuracoesService.obterApiKey(),
  });
  const apiKey = data?.data?.apiKey || '';

  const { data: cfgResp } = useQuery({ queryKey: ['configuracoes'], queryFn: () => configuracoesService.obter() });
  const senhaMestraDefinida = !!cfgResp?.data?.senha_mestra_definida;

  const salvarMestra = useMutation({
    mutationFn: () => configuracoesService.definirSenhaMestra(novaMestra.trim()),
    onSuccess: () => {
      toast.success('Senha mestra definida.');
      setNovaMestra('');
      qc.invalidateQueries({ queryKey: ['configuracoes'] });
    },
    onError: (e) => toast.error(e.response?.data?.message || 'Erro ao definir a senha mestra.'),
  });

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
    <div className="space-y-4">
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

    {/* SENHA MESTRA */}
    <div className="bg-gradient-to-r from-[#0B192C] to-[#1E2E46] p-5 rounded-xl text-white space-y-3.5 border border-slate-800 shadow-md">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-indigo-500/20 rounded-lg border border-indigo-500/30">
          <ShieldCheck className="w-5 h-5 text-indigo-400" />
        </div>
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
            Senha Mestra {senhaMestraDefinida ? '· definida' : '· não definida'}
          </h4>
          <p className="text-[11px] text-slate-300 leading-relaxed mt-0.5">
            Exigida para confirmar mudanças sensíveis de status (ex.: colocar cotação em
            <strong> "Aguardando Fornecedor"</strong>). Enquanto não definida, o sistema aceita a
            <strong> senha do próprio usuário</strong> como confirmação.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
        <input
          type="password"
          value={novaMestra}
          onChange={(e) => setNovaMestra(e.target.value)}
          placeholder={senhaMestraDefinida ? 'Nova senha mestra (mín. 4)' : 'Definir senha mestra (mín. 4)'}
          className="flex-1 font-mono text-[12px] bg-black/30 border border-[#2E3F59]/80 rounded-lg px-3 py-2.5 text-white placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-400"
        />
        <button
          onClick={() => novaMestra.trim().length >= 4 && salvarMestra.mutate()}
          disabled={salvarMestra.isPending || novaMestra.trim().length < 4}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-xs px-4 py-3 rounded-xl transition uppercase tracking-wider cursor-pointer"
        >
          {salvarMestra.isPending ? 'Salvando...' : senhaMestraDefinida ? 'Atualizar' : 'Definir'}
        </button>
      </div>
    </div>
    </div>
  );
}
