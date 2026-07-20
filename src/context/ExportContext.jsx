'use client';

import { createContext, useContext, useState, useCallback } from 'react';

const ExportContext = createContext(null);

// Guarda a cotação atualmente aberta (aba Comparativo montada), para que o
// menu de Exportação global do Header possa gerar PNG/PDF/Texto dela.
export function ExportProvider({ children }) {
  const [activeQuote, setActiveQuote] = useState(null);

  const registrarCotacao = useCallback((cotacao) => setActiveQuote(cotacao), []);
  const limparCotacao = useCallback(() => setActiveQuote(null), []);

  return (
    <ExportContext.Provider value={{ activeQuote, registrarCotacao, limparCotacao }}>
      {children}
    </ExportContext.Provider>
  );
}

export function useExport() {
  const ctx = useContext(ExportContext);
  if (!ctx) throw new Error('useExport deve ser usado dentro de ExportProvider');
  return ctx;
}
