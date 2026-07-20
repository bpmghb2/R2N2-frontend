'use client';

import { useState } from 'react';
import { motion } from 'motion/react';

// Modal de ação genérico: confirmação com comentário/justificativa opcional.
export default function AcaoModal({
  titulo,
  descricao,
  comentarioLabel,
  comentarioObrigatorio = false,
  placeholder = '',
  confirmarLabel = 'Confirmar',
  cor = 'slate',
  onConfirmar,
  onFechar,
  carregando = false,
}) {
  const [comentario, setComentario] = useState('');

  const cores = {
    slate: 'bg-slate-900 hover:bg-slate-800',
    emerald: 'bg-emerald-600 hover:bg-emerald-700',
    rose: 'bg-rose-600 hover:bg-rose-700',
    amber: 'bg-amber-600 hover:bg-amber-700',
    sky: 'bg-sky-600 hover:bg-sky-700',
  };

  const confirmar = () => {
    if (comentarioObrigatorio && !comentario.trim()) return;
    onConfirmar(comentario.trim());
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="no-print fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs font-sans text-left text-xs"
    >
      <motion.div
        initial={{ scale: 0.95, y: 15 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 15 }}
        className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col p-6"
      >
        <h3 className="font-display font-medium text-lg tracking-wider uppercase mb-2">{titulo}</h3>
        {descricao && <p className="text-slate-500 mb-4">{descricao}</p>}

        {comentarioLabel && (
          <div className="mb-2">
            <label className="block text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-1">
              {comentarioLabel}
              {comentarioObrigatorio && <span className="text-rose-500"> *</span>}
            </label>
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              rows={2}
              autoFocus
              placeholder={placeholder}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-slate-400 bg-slate-50/50 text-slate-800 text-[11px]"
            />
          </div>
        )}

        <div className="mt-4 flex justify-end gap-3">
          <button onClick={onFechar} className="px-4 py-2 text-slate-500 hover:text-slate-800 cursor-pointer">
            Cancelar
          </button>
          <button
            onClick={confirmar}
            disabled={carregando || (comentarioObrigatorio && !comentario.trim())}
            className={`px-4 py-2 text-white rounded-lg font-bold cursor-pointer disabled:opacity-50 ${cores[cor] || cores.slate}`}
          >
            {carregando ? 'Aguarde...' : confirmarLabel}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
